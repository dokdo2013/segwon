"""수집 결과(data/raw/kakao/*.jsonl)를 상태 원장과 합치고, 웹에서 쓰는 정적 데이터를 만든다.

1) 상태 원장(state/stores.jsonl.gz)과 비교해 폐점 후보를 처리한다.
   - 이번 수집에 보이면 status=active, miss=0, last_seen=오늘
   - 안 보이면 miss+1. miss>=1 은 suspect(화면에 '확인 필요' 표시), miss>=CLOSE_AFTER 는 closed(제외)
   - 브랜드 수집이 통째로 실패했거나(파일 없음) 지점 수가 직전보다 30% 넘게 줄면 그 브랜드는 원장을 바꾸지 않는다(품질 게이트).
2) 정적 데이터(public/data)
   - meta.json: 브랜드 목록·기준일·격자 설정
   - t/<ty>_<tx>.json: 작은 격자(타일)마다 지점 목록. 점 주변 반경 R 안의 지점은 타일로 정확히 찾는다.
   - f/<cy>_<cx>.json: 큰 격자마다 '반경 R 밖일 수 있는 브랜드'의 최근접 후보. 어느 점이든 최근접이 이 후보 안에 있다.

사용: python3 pipeline/build.py [--date YYYY-MM-DD]
"""
from __future__ import annotations

import argparse
import datetime as dt
import gzip
import json
import math
import os
import shutil
import sys

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "data", "raw", "kakao")
STATE = os.path.join(ROOT, "state", "stores.jsonl.gz")
OUT = os.path.join(ROOT, "public", "data")

CLOSE_AFTER = 3          # 연속 3번 안 보이면 폐점으로 본다
DROP_GATE = 0.30         # 브랜드 지점 수가 30% 넘게 줄면 그 브랜드 갱신을 막는다
TILE_LAT = 0.05          # 약 5.5km
TILE_LNG = 0.0625        # 약 5.4~5.8km(한국 위도)
R_KM = 3.0               # 타일로 보장하는 반경
CELL_LAT = 0.25          # 큰 격자(타일 5x5)
CELL_LNG = 0.3125
BBOX = (32.9, 124.0, 38.9, 132.1)  # 남, 서, 북, 동 (마라도~백령도~독도)
KM_LAT = 111.32


def km_lng(lat):
    return 111.32 * np.cos(np.radians(lat))


def fmt_addr(r: dict) -> str:
    a = r.get("addr") or ""
    if "|" in a:
        p = a.split("|")
        sido, sgg, x, road, main, sub = (p + [""] * 6)[:6]
        num = main + (f"-{sub}" if sub and sub != "0" else "")
        s = " ".join(v for v in (sido, sgg, x, road, num) if v)
        return s or (r.get("jibun") or "")
    return a or (r.get("jibun") or "")


def load_state() -> dict:
    st = {}
    if os.path.exists(STATE):
        with gzip.open(STATE, "rt", encoding="utf-8") as f:
            for line in f:
                r = json.loads(line)
                st[r["key"]] = r
    return st


def save_state(st: dict):
    os.makedirs(os.path.dirname(STATE), exist_ok=True)
    tmp = STATE + ".tmp"
    with gzip.open(tmp, "wt", encoding="utf-8", compresslevel=9) as f:
        for k in sorted(st):
            f.write(json.dumps(st[k], ensure_ascii=False, separators=(",", ":")) + "\n")
    os.replace(tmp, STATE)


def merge(brands, today, log):
    """원장 갱신. 반환: (원장, 브랜드별 리포트)"""
    st = load_state()
    report = {}
    for b in brands:
        bid = b["id"]
        path = os.path.join(RAW, f"{bid}.jsonl")
        prev_active = [r for r in st.values() if r["brand"] == bid and r["status"] != "closed"]
        if not os.path.exists(path):
            report[bid] = {"gate": "no-file", "seen": 0, "prev": len(prev_active)}
            log(f"GATE {bid}: 수집 파일 없음, 원장 유지")
            continue
        rows = [json.loads(l) for l in open(path, encoding="utf-8") if l.strip()]
        seen = {f"{bid}:{r['id']}": r for r in rows}
        if prev_active and len(seen) < len(prev_active) * (1 - DROP_GATE):
            report[bid] = {"gate": "drop", "seen": len(seen), "prev": len(prev_active)}
            log(f"GATE {bid}: {len(prev_active)} -> {len(seen)} 급감, 원장 유지")
            continue
        for key, r in seen.items():
            old = st.get(key)
            st[key] = {
                "key": key, "brand": bid, "name": r["name"], "lat": r["lat"], "lng": r["lng"],
                "addr": fmt_addr(r), "first_seen": old["first_seen"] if old else today,
                "last_seen": today, "miss": 0, "status": "active",
            }
        for key, r in st.items():
            if r["brand"] == bid and key not in seen and r["status"] != "closed":
                r["miss"] += 1
                r["status"] = "closed" if r["miss"] >= CLOSE_AFTER else "suspect"
        report[bid] = {"gate": "ok", "seen": len(seen), "prev": len(prev_active)}
    return st, report


def tile_of(lat, lng):
    return int(math.floor(lat / TILE_LAT)), int(math.floor(lng / TILE_LNG))


def cell_of(lat, lng):
    return int(math.floor(lat / CELL_LAT)), int(math.floor(lng / CELL_LNG))


def write_json(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))


SAMPLE = 0.01  # 표본 격자 간격(도)
PROJ_COS = math.cos(math.radians(36.0))
SLACK = 1.06  # 고정 투영(cos 36도)의 거리 오차(최대 약 4%)를 덮는 여유


def proj(lat, lng):
    lat = np.asarray(lat, dtype=float)
    lng = np.asarray(lng, dtype=float)
    return np.stack([lng * KM_LAT * PROJ_COS, lat * KM_LAT], axis=-1)


def far_candidates(brands, bidx, live, log):
    """큰 격자마다, 반경 R 안에 지점이 없을 수 있는 점들의 최근접 후보를 모은다.

    표본점 q(간격 SAMPLE)마다 최근접 거리 d(q)를 구한다. 격자 안 어느 점 p든 가장 가까운 표본점까지
    h(반대각선) 이내이므로 nearest(p) <= d(q)+h 이고, p의 실제 최근접 s는 dist(q,s) <= d(q)+2h 이다.
    따라서 d(q) > R-h 인 표본점에 대해 반경 (d(q)+2h)*SLACK 안의 지점을 모두 넣으면 정확하다.
    d(q) <= R-h 인 곳은 nearest(p) <= R 이라 타일만으로 정확하다.
    """
    from scipy.spatial import cKDTree

    s_lat, w_lng, n_lat, e_lng = BBOX
    lats = np.arange(s_lat, n_lat + 1e-9, SAMPLE)
    lngs = np.arange(w_lng, e_lng + 1e-9, SAMPLE)
    glat, glng = np.meshgrid(lats, lngs, indexing="ij")
    glat, glng = glat.ravel(), glng.ravel()
    q = proj(glat, glng)
    h = 0.5 * math.hypot(SAMPLE * KM_LAT, SAMPLE * KM_LAT * math.cos(math.radians(33)))
    # 표본점 q가 맡는 영역(q ± 간격/2 사각형)이 닿는 큰 격자 전부에 후보를 넣는다(격자 경계 처리)
    half = SAMPLE / 2 + 1e-9
    corner_cells = [
        (np.floor((glat + dy) / CELL_LAT).astype(int), np.floor((glng + dx) / CELL_LNG).astype(int))
        for dy in (-half, half) for dx in (-half, half)
    ]
    out: dict = {}
    by_brand = {}
    for r in live:
        by_brand.setdefault(r["brand"], []).append(r)
    for bid, rows in by_brand.items():
        pts = proj([r["lat"] for r in rows], [r["lng"] for r in rows])
        tree = cKDTree(pts)
        d, _ = tree.query(q, k=1)
        need = np.nonzero(d * SLACK > R_KM - h)[0]
        if len(need) == 0:
            continue
        radii = (d[need] + 2 * h) * SLACK + 0.05
        lists = tree.query_ball_point(q[need], r=radii)
        per_cell: dict = {}
        for k, idxs in zip(need, lists):
            for cy_arr, cx_arr in corner_cells:
                per_cell.setdefault((int(cy_arr[k]), int(cx_arr[k])), set()).update(idxs)
        bi = bidx[bid]
        for c, idxs in per_cell.items():
            out.setdefault(c, {})[bi] = [[rows[i]["lat"], rows[i]["lng"], rows[i]["name"], rows[i]["addr"],
                                         1 if rows[i]["status"] == "suspect" else 0] for i in sorted(idxs)]
    for (cy, cx), v in out.items():
        write_json(os.path.join(OUT, "f", f"{cy}_{cx}.json"), v)
    return len(out)


def build_static(brands, st, today, report, log):
    bidx = {b["id"]: i for i, b in enumerate(brands)}
    live = [r for r in st.values() if r["status"] != "closed" and r["brand"] in bidx]
    live.sort(key=lambda r: (r["brand"], r["key"]))
    if os.path.exists(OUT):
        shutil.rmtree(OUT)

    # 1) 타일
    tiles: dict = {}
    for r in live:
        tiles.setdefault(tile_of(r["lat"], r["lng"]), []).append(r)
    for (ty, tx), rows in tiles.items():
        write_json(os.path.join(OUT, "t", f"{ty}_{tx}.json"), {
            "b": [bidx[r["brand"]] for r in rows],
            "la": [r["lat"] for r in rows],
            "ln": [r["lng"] for r in rows],
            "n": [r["name"] for r in rows],
            "a": [r["addr"] for r in rows],
            "s": [1 if r["status"] == "suspect" else 0 for r in rows],
        })

    # 2) 큰 격자의 먼 후보 (반경 R 안에 지점이 없을 수 있는 곳만)
    n_cells = far_candidates(brands, bidx, live, log)

    counts = {}
    for r in live:
        counts[r["brand"]] = counts.get(r["brand"], 0) + 1
    ref_path = os.path.join(ROOT, "pipeline", "reference.json")
    ref = json.load(open(ref_path, encoding="utf-8"))["brands"] if os.path.exists(ref_path) else {}
    meta = {
        "date": today,
        "tile": {"lat": TILE_LAT, "lng": TILE_LNG, "r_km": R_KM},
        "cell": {"lat": CELL_LAT, "lng": CELL_LNG},
        "bbox": BBOX,
        "tiles": sorted(f"{a}_{b}" for a, b in tiles),
        "brands": [{
            "id": b["id"], "name": b["name"], "label": b["label"], "category": b["category"],
            "count": counts.get(b["id"], 0),
            "ref": ref.get(b["id"], {}).get("kakao_total"),
            "updated": today if report.get(b["id"], {}).get("gate") == "ok" else None,
        } for b in brands],
    }
    write_json(os.path.join(OUT, "meta.json"), meta)
    log(f"static: stores={len(live)} tiles={len(tiles)} far_cells={n_cells}")
    return counts


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--date", default=dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).strftime("%Y-%m-%d"))
    a = ap.parse_args()
    brands = json.load(open(os.path.join(ROOT, "pipeline", "brands.json"), encoding="utf-8"))
    log = lambda *x: print(*x, flush=True)  # noqa: E731
    st, report = merge(brands, a.date, log)
    save_state(st)
    counts = build_static(brands, st, a.date, report, log)
    rep = {"date": a.date, "brands": {b["id"]: {**report.get(b["id"], {}), "live": counts.get(b["id"], 0)} for b in brands}}
    write_json(os.path.join(ROOT, "state", "last-build.json"), rep)
    bad = [k for k, v in report.items() if v.get("gate") != "ok"]
    log("gates:", ",".join(bad) or "none")


if __name__ == "__main__":
    sys.exit(main())

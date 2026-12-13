"""전국 육각형 스팟 랭킹 + 최신 행정동(2026-10-01) 랭킹 + 오프라인 행정동 판정 타일을 생성한다.

입력:
  - state/stores.jsonl.gz         (build.py 원장)
  - pipeline/brands.json          (브랜드 목록)
  - pipeline/adm_20261001.json.gz (최신 행정동 경계, prepare_adm.py 생성)
  - state/rank-prev.json.gz       (선택, 직전 주 순위 스냅샷)

출력:
  - public/data/rank/summary.json (전국 스팟 TOP 100, 시군구 랭킹, 전국 분포 히스토그램)
  - public/data/rank/dongs.json   (전국 3,559개 행정동 랭킹)
  - public/data/adm/<cy>_<cx>.json(큰 격자별 경량 행정동 경계: 좌표→행정동 오프라인 판정)
  - state/rank-prev.json.gz       (다음 주 비교용 순위 스냅샷)

사용: python3 pipeline/rank.py [--date YYYY-MM-DD]
"""
from __future__ import annotations

import argparse
import datetime as dt
import gzip
import json
import math
import os
import re
import shutil
import sys
import time

import numpy as np
from scipy.spatial import cKDTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hexgrid  # noqa: E402
from prepare_adm import dp_simplify  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATE = os.path.join(ROOT, "state", "stores.jsonl.gz")
PREV_RANK = os.path.join(ROOT, "state", "rank-prev.json.gz")
ADM_PATH = os.path.join(ROOT, "pipeline", "adm_20261001.json.gz")
BRANDS_PATH = os.path.join(ROOT, "pipeline", "brands.json")
OUT_RANK = os.path.join(ROOT, "public", "data", "rank")
OUT_ADM = os.path.join(ROOT, "public", "data", "adm")

CELL_LAT = 0.25
CELL_LNG = 0.3125
SLACK = 1.06
TOP_SPOTS = 100
ADM_TILE_TOL = 0.00055  # 런타임 행정동 판정용 경량 단순화(~55m)

ROAD_RE = re.compile(r"([가-힣0-9]+(?:로|길|대로)(?:[0-9]+번?(?:길|가길|나길|다길))?)")


def write_json(path: str, obj) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))


def load_live_stores(brands: list[dict]) -> list[dict]:
    bset = {b["id"] for b in brands}
    live: list[dict] = []
    with gzip.open(STATE, "rt", encoding="utf-8") as f:
        for line in f:
            r = json.loads(line)
            if r.get("status") != "closed" and r.get("brand") in bset:
                live.append(r)
    live.sort(key=lambda r: (r["brand"], r["key"]))
    return live


def load_adm(path: str = ADM_PATH) -> dict:
    with gzip.open(path, "rt", encoding="utf-8") as f:
        return json.load(f)


def pip_ring(px: np.ndarray, py: np.ndarray, ring: np.ndarray) -> np.ndarray:
    """Ray-casting 점-다각형 내부 판정 (벡터화)."""
    x1 = ring[:-1, 0]
    y1 = ring[:-1, 1]
    x2 = ring[1:, 0]
    y2 = ring[1:, 1]
    inside = np.zeros(len(px), dtype=bool)
    for i in range(len(x1)):
        ya, yb = y1[i], y2[i]
        cond = (ya > py) != (yb > py)
        if not np.any(cond):
            continue
        idx = np.nonzero(cond)[0]
        xint = x1[i] + (py[idx] - ya) * (x2[i] - x1[i]) / (yb - ya)
        inside[idx] ^= px[idx] < xint
    return inside


def prepare_adm_polys(adms: list[dict]):
    parsed = []
    for a in adms:
        np_polys = []
        for poly in a["polys"]:
            rings = [np.asarray(r, dtype=np.float64) for r in poly]
            xs = rings[0][:, 0]
            ys = rings[0][:, 1]
            np_polys.append((float(xs.min()), float(ys.min()), float(xs.max()), float(ys.max()), rings))
        parsed.append((a["i"], tuple(a["bbox"]), np_polys))
    return parsed


def assign_adm(lngs: np.ndarray, lats: np.ndarray, adms: list[dict], parsed_polys, fallback_km: float = 2.0) -> np.ndarray:
    """각 (lng, lat)에 해당하는 행정동 인덱스(0..N-1)를 찾는다. 미세 해안 오차는 fallback_km 이내 최근접으로 보정."""
    out = np.full(len(lngs), -1, dtype=np.int32)
    for ai, (minx, miny, maxx, maxy), np_polys in parsed_polys:
        cand = np.nonzero((out == -1) & (lngs >= minx) & (lngs <= maxx) & (lats >= miny) & (lats <= maxy))[0]
        if len(cand) == 0:
            continue
        cx, cy = lngs[cand], lats[cand]
        hit = np.zeros(len(cand), dtype=bool)
        for pminx, pminy, pmaxx, pmaxy, rings in np_polys:
            pc = np.nonzero((~hit) & (cx >= pminx) & (cx <= pmaxx) & (cy >= pminy) & (cy <= pmaxy))[0]
            if len(pc) == 0:
                continue
            ins = pip_ring(cx[pc], cy[pc], rings[0])
            for hole in rings[1:]:
                if np.any(ins):
                    ins &= ~pip_ring(cx[pc], cy[pc], hole)
            hit[pc] |= ins
        out[cand[hit]] = ai

    miss = np.nonzero(out == -1)[0]
    if len(miss) > 0 and fallback_km > 0:
        # 행정동 경계 꼭짓점들로 최근접 보정 (해안·매립지·섬 끝자락 처리)
        v_x = []
        v_y = []
        v_adm = []
        for ai, _, np_polys in parsed_polys:
            for _, _, _, _, rings in np_polys:
                ext = rings[0]
                step = max(1, len(ext) // 80)
                sub = ext[::step]
                v_x.append(sub[:, 0])
                v_y.append(sub[:, 1])
                v_adm.append(np.full(len(sub), ai, dtype=np.int32))
        vx = np.concatenate(v_x)
        vy = np.concatenate(v_y)
        va = np.concatenate(v_adm)
        vpx, vpy = hexgrid.latlng_to_xy(vy, vx)
        vtree = cKDTree(np.stack([vpx, vpy], axis=-1))
        mpx, mpy = hexgrid.latlng_to_xy(lats[miss], lngs[miss])
        d, idx = vtree.query(np.stack([mpx, mpy], axis=-1), k=1)
        ok = d <= fallback_km
        out[miss[ok]] = va[idx[ok]]
    return out


def eval_points(
    qlats: np.ndarray,
    qlngs: np.ndarray,
    store_lats: np.ndarray,
    store_lngs: np.ndarray,
    store_bidxs: np.ndarray,
    tree: cKDTree,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """질의 좌표 배열마다 정확한 하버사인 기준 (10분 세권 브랜드 수, 3분 초세권 브랜드 수, 10분 내 총 지점 수)를 구한다."""
    qx, qy = hexgrid.latlng_to_xy(qlats, qlngs)
    qpts = np.stack([qx, qy], axis=-1)
    nbrs = tree.query_ball_point(qpts, r=hexgrid.SEGWON_RADIUS_KM * SLACK)

    n = len(qlats)
    seg = np.zeros(n, dtype=np.int32)
    cho = np.zeros(n, dtype=np.int32)
    tot = np.zeros(n, dtype=np.int32)

    s_lat_rad = np.radians(store_lats)
    s_lng_rad = np.radians(store_lngs)
    cos_s_lat = np.cos(s_lat_rad)
    q_lat_rad = np.radians(qlats)
    q_lng_rad = np.radians(qlngs)
    cos_q_lat = np.cos(q_lat_rad)

    r10 = hexgrid.SEGWON_RADIUS_KM
    r3 = hexgrid.CHO_RADIUS_KM

    for i, js in enumerate(nbrs):
        if not js:
            continue
        js_arr = np.asarray(js, dtype=np.int32)
        dla = s_lat_rad[js_arr] - q_lat_rad[i]
        dln = s_lng_rad[js_arr] - q_lng_rad[i]
        a = np.sin(dla * 0.5) ** 2 + cos_q_lat[i] * cos_s_lat[js_arr] * (np.sin(dln * 0.5) ** 2)
        km = 2.0 * 6371.0088 * np.arcsin(np.sqrt(np.minimum(1.0, a)))
        in10 = js_arr[km <= r10]
        if len(in10) == 0:
            continue
        tot[i] = len(in10)
        seg[i] = len(np.unique(store_bidxs[in10]))
        in3 = js_arr[km <= r3]
        if len(in3) > 0:
            cho[i] = len(np.unique(store_bidxs[in3]))
    return seg, cho, tot


def competition_ranks(keys: list[tuple]) -> list[int]:
    """내림차순 정렬된 키 목록에 표준 경쟁 순위(1, 2, 2, 4)를 매긴다."""
    ranks: list[int] = []
    prev = None
    cur_rank = 0
    for idx, k in enumerate(keys, 1):
        if k != prev:
            cur_rank = idx
            prev = k
        ranks.append(cur_rank)
    return ranks


def road_hint(addr: str) -> str:
    if not addr:
        return ""
    m = ROAD_RE.search(addr)
    return m.group(1) if m else ""


def load_prev_snapshot(today: str) -> dict:
    """직전 주 스냅샷을 읽는다. 같은 날 재실행이면 기존 prev를 유지한다."""
    if not os.path.exists(PREV_RANK):
        return {}
    try:
        with gzip.open(PREV_RANK, "rt", encoding="utf-8") as f:
            snap = json.load(f)
    except Exception:
        return {}
    cur = snap.get("current") or {}
    if cur.get("date") and cur.get("date") != today:
        return cur
    return snap.get("prev") or {}


def save_snapshot(today: str, cur_snap: dict, prev_snap: dict) -> None:
    os.makedirs(os.path.dirname(PREV_RANK), exist_ok=True)
    tmp = PREV_RANK + ".tmp"
    with gzip.open(tmp, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump({"current": cur_snap, "prev": prev_snap}, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, PREV_RANK)


def build_adm_tiles(adms: list[dict], out_dir: str) -> list[str]:
    """큰 격자(CELL_LAT × CELL_LNG)별 경량 행정동 폴리곤 파일을 생성한다."""
    if os.path.exists(out_dir):
        shutil.rmtree(out_dir)
    os.makedirs(out_dir, exist_ok=True)

    cells: dict[tuple[int, int], list] = {}
    for a in adms:
        minx, miny, maxx, maxy = a["bbox"]
        # 경량 단순화 (외곽선 + 구멍 유지)
        slim_polys = []
        for poly in a["polys"]:
            rings = [dp_simplify(r, ADM_TILE_TOL) for r in poly]
            slim_polys.append(rings)
        entry = [a["i"], [round(minx, 4), round(miny, 4), round(maxx, 4), round(maxy, 4)], slim_polys]

        cy0 = int(math.floor(miny / CELL_LAT))
        cy1 = int(math.floor(maxy / CELL_LAT))
        cx0 = int(math.floor(minx / CELL_LNG))
        cx1 = int(math.floor(maxx / CELL_LNG))
        for cy in range(cy0, cy1 + 1):
            for cx in range(cx0, cx1 + 1):
                cells.setdefault((cy, cx), []).append(entry)

    keys = sorted(cells.keys())
    for cy, cx in keys:
        write_json(os.path.join(out_dir, f"{cy}_{cx}.json"), cells[(cy, cx)])
    return [f"{cy}_{cx}" for cy, cx in keys]


def build_ranking(
    brands: list[dict],
    live: list[dict],
    adm_doc: dict,
    today: str,
    prev_snap: dict,
    out_rank: str = OUT_RANK,
    out_adm: str = OUT_ADM,
    log=print,
) -> tuple[dict, list[dict], dict]:
    t0 = time.time()
    nb = len(brands)
    bidx_map = {b["id"]: i for i, b in enumerate(brands)}
    adms = adm_doc["adms"]
    parsed_polys = prepare_adm_polys(adms)

    s_lats = np.array([r["lat"] for r in live], dtype=np.float64)
    s_lngs = np.array([r["lng"] for r in live], dtype=np.float64)
    s_bidxs = np.array([bidx_map[r["brand"]] for r in live], dtype=np.int32)
    sx, sy = hexgrid.latlng_to_xy(s_lats, s_lngs)
    s_pts = np.stack([sx, sy], axis=-1)
    tree = cKDTree(s_pts)

    # 1) 모든 지점 좌표의 정확한 세권 계산
    s_seg, s_cho, s_tot = eval_points(s_lats, s_lngs, s_lats, s_lngs, s_bidxs, tree)
    log(f"rank: store metrics {len(live)} in {time.time() - t0:.2f}s")

    # 2) 전국 육각형 구역(R = 515.4m, 도보 10분 반경) 후보 생성 + 내부 탐색
    t1 = time.time()
    sq, sr = hexgrid.xy_to_hex(sx, sy)
    cand_hex: set[tuple[int, int]] = set()
    for dq, dr in hexgrid.RING1_OFFSETS:
        cand_hex.update(zip((sq + dq).tolist(), (sr + dr).tolist()))
    cand_list = sorted(cand_hex)
    cq = np.array([c[0] for c in cand_list], dtype=np.int32)
    cr = np.array([c[1] for c in cand_list], dtype=np.int32)
    hcx, hcy = hexgrid.hex_to_xy(cq, cr)

    # 각 육각형의 최고점(Peak): 지점 좌표 먼저 반영
    hex_best: dict[tuple[int, int], tuple[tuple[int, int, int], float, float, int]] = {}
    for i in range(len(live)):
        key = (int(sq[i]), int(sr[i]))
        score = (int(s_seg[i]), int(s_cho[i]), int(s_tot[i]))
        cur = hex_best.get(key)
        if cur is None or score > cur[0]:
            hex_best[key] = (score, float(s_lats[i]), float(s_lngs[i]), i)

    # 육각형 내부 7개 표본점(중심 + 6방향 반반경)도 함께 평가 → 지점 없는 주거 육각형과 사거리 중심 보완
    offsets = hexgrid.hex_sample_offsets_km()
    ox = np.array([o[0] for o in offsets], dtype=np.float64)
    oy = np.array([o[1] for o in offsets], dtype=np.float64)
    sample_x = (hcx[:, None] + ox[None, :]).ravel()
    sample_y = (hcy[:, None] + oy[None, :]).ravel()
    sample_lat, sample_lng = hexgrid.xy_to_latlng(sample_x, sample_y)
    g_seg, g_cho, g_tot = eval_points(sample_lat, sample_lng, s_lats, s_lngs, s_bidxs, tree)

    n_off = len(offsets)
    for ci, key in enumerate(cand_list):
        base = ci * n_off
        for j in range(n_off):
            k = base + j
            if g_seg[k] == 0:
                continue
            score = (int(g_seg[k]), int(g_cho[k]), int(g_tot[k]))
            cur = hex_best.get(key)
            if cur is None or score > cur[0]:
                hex_best[key] = (score, float(sample_lat[k]), float(sample_lng[k]), -1)

    # 1세권 이상 활성 육각형 전체 분포 히스토그램
    hex_dist = [0] * (nb + 1)
    active_hex = [(key, val) for key, val in hex_best.items() if val[0][0] > 0]
    for _, (score, _, _, _) in active_hex:
        hex_dist[score[0]] += 1
    active_hex.sort(key=lambda x: (x[1][0], -x[0][0], -x[0][1]), reverse=True)

    # 인접 1링 억제(NMS)로 전국 최강 스팟 TOP 100 선정
    kept_spots = []
    blocked: set[tuple[int, int]] = set()
    for key, val in active_hex:
        if key in blocked:
            continue
        kept_spots.append((key, val))
        q, r = key
        for dq, dr in hexgrid.RING1_OFFSETS:
            blocked.add((q + dq, r + dr))
        if len(kept_spots) >= TOP_SPOTS:
            break

    spot_lats = np.array([v[1] for _, v in kept_spots], dtype=np.float64)
    spot_lngs = np.array([v[2] for _, v in kept_spots], dtype=np.float64)
    spot_adms = assign_adm(spot_lngs, spot_lats, adms, parsed_polys)

    prev_spots = prev_snap.get("spots") or {}
    spot_scores = [v[0] for _, v in kept_spots]
    spot_ranks = competition_ranks(spot_scores)
    spots_out = []
    cur_spots_snap = {}
    for idx, ((q, r), (score, plat, plng, store_idx)) in enumerate(kept_spots):
        rk = spot_ranks[idx]
        hk = f"{q}_{r}"
        cur_spots_snap[hk] = rk
        prev_rk = prev_spots.get(hk)
        delta = (prev_rk - rk) if isinstance(prev_rk, int) else None
        ai = int(spot_adms[idx])
        adm = adms[ai] if ai >= 0 else None
        hlat, hlng = hexgrid.hex_to_latlng(q, r)
        # 가장 가까운 지점 도로명 힌트
        if store_idx >= 0:
            near_addr = live[store_idx]["addr"]
        else:
            px, py = hexgrid.latlng_to_xy(plat, plng)
            _, ni = tree.query([float(px), float(py)], k=1)
            near_addr = live[int(ni)]["addr"]
        hint = road_hint(near_addr)
        spots_out.append({
            "rank": rk,
            "delta": delta,
            "q": q,
            "r": r,
            "lat": round(plat, 5),
            "lng": round(plng, 5),
            "hex_lat": round(float(hlat), 5),
            "hex_lng": round(float(hlng), 5),
            "segwon": score[0],
            "cho": score[1],
            "stores": score[2],
            "adm_cd": adm["cd"] if adm else "",
            "adm_nm": adm["nm"] if adm else "",
            "sido": adm["sido"] if adm else "",
            "sgg": adm["sgg"] if adm else "",
            "dong": adm["dong"] if adm else "",
            "hint": hint,
        })
    log(f"rank: hex active={len(active_hex)} top={len(spots_out)} in {time.time() - t1:.2f}s")

    # 3) 전국 3,559개 행정동 랭킹 (지점 + 활성 육각형 최고점을 행정동에 귀속)
    t2 = time.time()
    store_adm = assign_adm(s_lngs, s_lats, adms, parsed_polys)
    by_adm_stores: dict[int, list[int]] = {}
    for i in range(len(live)):
        ai = int(store_adm[i])
        if ai >= 0:
            by_adm_stores.setdefault(ai, []).append(i)

    # 지점이 없는 행정동은 대표 좌표의 세권 수를 계산
    empty_adms = [a for a in adms if a["i"] not in by_adm_stores]
    empty_map: dict[int, tuple[int, int, int]] = {}
    if empty_adms:
        elats = np.array([a["lat"] for a in empty_adms], dtype=np.float64)
        elngs = np.array([a["lng"] for a in empty_adms], dtype=np.float64)
        eseg, echo, etot = eval_points(elats, elngs, s_lats, s_lngs, s_bidxs, tree)
        for j, a in enumerate(empty_adms):
            empty_map[a["i"]] = (int(eseg[j]), int(echo[j]), int(etot[j]))

    # 활성 육각형 최고점 중 행정동에 더 높은 점이 있으면 반영 (지점이 없는 경계부 보완)
    hex_peak_lats = np.array([v[1] for _, v in active_hex], dtype=np.float64)
    hex_peak_lngs = np.array([v[2] for _, v in active_hex], dtype=np.float64)
    hex_adm = assign_adm(hex_peak_lngs, hex_peak_lats, adms, parsed_polys)
    adm_hex_best: dict[int, tuple[tuple[int, int, int], float, float]] = {}
    for j, (_, (score, plat, plng, _)) in enumerate(active_hex):
        ai = int(hex_adm[j])
        if ai < 0:
            continue
        cur = adm_hex_best.get(ai)
        if cur is None or score > cur[0]:
            adm_hex_best[ai] = (score, plat, plng)

    dong_rows = []
    for a in adms:
        ai = a["i"]
        idxs = by_adm_stores.get(ai, [])
        if idxs:
            best_i = max(idxs, key=lambda i: (int(s_seg[i]), int(s_cho[i]), int(s_tot[i])))
            peak_score = (int(s_seg[best_i]), int(s_cho[best_i]), int(s_tot[best_i]))
            plat, plng = float(s_lats[best_i]), float(s_lngs[best_i])
            med = round(float(np.median(s_seg[idxs])), 1)
        else:
            peak_score = empty_map.get(ai, (0, 0, 0))
            plat, plng = float(a["lat"]), float(a["lng"])
            med = float(peak_score[0])

        hb = adm_hex_best.get(ai)
        if hb is not None and hb[0] > peak_score:
            peak_score = hb[0]
            plat, plng = hb[1], hb[2]
            if not idxs:
                med = float(peak_score[0])

        dong_rows.append({
            "i": ai,
            "cd": a["cd"],
            "nm": a["nm"],
            "sido": a["sido"],
            "sgg": a["sgg"],
            "dong": a["dong"],
            "peak": peak_score[0],
            "cho": peak_score[1],
            "tot10": peak_score[2],
            "med": med,
            "stores": len(idxs),
            "lat": round(plat, 5),
            "lng": round(plng, 5),
        })

    # 전국 최고점 순위
    dong_rows.sort(key=lambda d: (d["peak"], d["cho"], d["med"], d["tot10"], d["stores"], d["cd"]), reverse=True)
    peak_ranks = competition_ranks([(d["peak"], d["cho"], d["med"]) for d in dong_rows])
    prev_dongs = prev_snap.get("dongs") or {}
    cur_dongs_snap = {}
    dong_dist = [0] * (nb + 1)
    for d, rk in zip(dong_rows, peak_ranks):
        d["rank"] = rk
        cur_dongs_snap[d["cd"]] = rk
        prev_rk = prev_dongs.get(d["cd"])
        d["delta"] = (prev_rk - rk) if isinstance(prev_rk, int) else None
        dong_dist[d["peak"]] += 1

    # 전국 생활권 중앙값 순위
    med_order = sorted(dong_rows, key=lambda d: (d["med"], d["peak"], d["cho"], d["stores"]), reverse=True)
    med_ranks = competition_ranks([(d["med"], d["peak"], d["cho"]) for d in med_order])
    for d, mrk in zip(med_order, med_ranks):
        d["med_rank"] = mrk

    # 시도 내 / 시군구 내 순위
    by_sido: dict[str, list[dict]] = {}
    by_sgg: dict[tuple[str, str], list[dict]] = {}
    for d in dong_rows:
        by_sido.setdefault(d["sido"], []).append(d)
        by_sgg.setdefault((d["sido"], d["sgg"]), []).append(d)

    for grp in by_sido.values():
        grp.sort(key=lambda d: (d["peak"], d["cho"], d["med"], d["tot10"]), reverse=True)
        rks = competition_ranks([(d["peak"], d["cho"], d["med"]) for d in grp])
        for d, rk in zip(grp, rks):
            d["sido_rank"] = rk
            d["sido_total"] = len(grp)

    sgg_rows = []
    for (sido, sgg), grp in by_sgg.items():
        grp.sort(key=lambda d: (d["peak"], d["cho"], d["med"], d["tot10"]), reverse=True)
        rks = competition_ranks([(d["peak"], d["cho"], d["med"]) for d in grp])
        for d, rk in zip(grp, rks):
            d["sgg_rank"] = rk
            d["sgg_total"] = len(grp)
        top = grp[0]
        sgg_rows.append({
            "sido": sido,
            "sgg": sgg,
            "peak": top["peak"],
            "cho": top["cho"],
            "med": round(float(np.median([x["med"] for x in grp])), 1),
            "dongs": len(grp),
            "stores": sum(x["stores"] for x in grp),
            "top_dong": top["dong"],
            "lat": top["lat"],
            "lng": top["lng"],
        })

    sgg_rows.sort(key=lambda x: (x["peak"], x["cho"], x["med"], x["stores"]), reverse=True)
    sgg_ranks = competition_ranks([(x["peak"], x["cho"], x["med"]) for x in sgg_rows])
    prev_sgg = prev_snap.get("sgg") or {}
    cur_sgg_snap = {}
    for x, rk in zip(sgg_rows, sgg_ranks):
        x["rank"] = rk
        sk = f"{x['sido']}|{x['sgg']}"
        cur_sgg_snap[sk] = rk
        prev_rk = prev_sgg.get(sk)
        x["delta"] = (prev_rk - rk) if isinstance(prev_rk, int) else None

    sidos_meta = sorted(
        [
            {
                "sido": sido,
                "dongs": len(grp),
                "peak": grp[0]["peak"],
                "top_dong": f"{grp[0]['sgg']} {grp[0]['dong']}",
            }
            for sido, grp in by_sido.items()
        ],
        key=lambda x: (-x["peak"], x["sido"]),
    )
    log(f"rank: dongs={len(dong_rows)} sgg={len(sgg_rows)} in {time.time() - t2:.2f}s")

    # 4) 오프라인 행정동 역지오코딩 타일 출력
    t3 = time.time()
    adm_cells = build_adm_tiles(adms, out_adm)
    log(f"rank: adm_cells={len(adm_cells)} in {time.time() - t3:.2f}s")

    # 5) 정적 JSON 저장
    if os.path.exists(out_rank):
        shutil.rmtree(out_rank)
    os.makedirs(out_rank, exist_ok=True)

    # dongs.json은 인덱스(i) 순으로 정렬해 adm_i로 O(1) 조회 가능하게 유지
    dongs_by_idx = sorted(dong_rows, key=lambda d: d["i"])
    for d in dongs_by_idx:
        d.pop("tot10", None)

    summary = {
        "date": today,
        "adm_version": adm_doc["version"],
        "adm_source": adm_doc["source"],
        "brand_count": nb,
        "store_count": len(live),
        "hex": {
            "radius_km": round(hexgrid.HEX_RADIUS_KM, 6),
            "spacing_km": round(hexgrid.HEX_SPACING_KM, 6),
            "area_km2": round(hexgrid.HEX_AREA_KM2, 4),
            "proj_lat": hexgrid.PROJ_LAT,
            "total_active": len(active_hex),
            "dist": hex_dist,
        },
        "dong_total": len(dong_rows),
        "dong_dist": dong_dist,
        "sgg_total": len(sgg_rows),
        "cell": {"lat": CELL_LAT, "lng": CELL_LNG},
        "adm_cells": adm_cells,
        "sidos": sidos_meta,
        "spots": spots_out,
        "sgg": sgg_rows,
    }
    write_json(os.path.join(out_rank, "summary.json"), summary)
    write_json(os.path.join(out_rank, "dongs.json"), dongs_by_idx)

    cur_snap = {
        "date": today,
        "brand_count": nb,
        "spots": cur_spots_snap,
        "dongs": cur_dongs_snap,
        "sgg": cur_sgg_snap,
    }
    log(f"rank: done in {time.time() - t0:.2f}s")
    return summary, dongs_by_idx, cur_snap


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--date", default=dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).strftime("%Y-%m-%d"))
    a = ap.parse_args()

    brands = json.load(open(BRANDS_PATH, encoding="utf-8"))
    live = load_live_stores(brands)
    adm_doc = load_adm(ADM_PATH)
    prev_snap = load_prev_snapshot(a.date)

    _, _, cur_snap = build_ranking(brands, live, adm_doc, a.date, prev_snap)
    save_snapshot(a.date, cur_snap, prev_snap)


if __name__ == "__main__":
    sys.exit(main())

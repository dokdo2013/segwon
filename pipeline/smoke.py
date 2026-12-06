"""운영 API에 전국 무작위 좌표를 넣어 모두 결과가 오는지와 응답 시간을 잰다.

좌표: 17개 시도마다 상가정보 업소 좌표를 무작위로 고르고 ±2km 흔든 점(도시·농어촌) + 섬 고정점.
사용: python3 pipeline/smoke.py --sangga DIR --base https://segwon.kr [--per 12]
결과: docs/SMOKE.md, docs/SMOKE.json(원시), state/smoke.json. 오류가 하나라도 있으면 exit 1.
"""
from __future__ import annotations

import argparse
import csv
import datetime as dt
import glob
import json
import math
import os
import random
import statistics
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GWANGJU = {"광산구", "남구", "동구", "북구", "서구"}
ISLANDS = [  # (이름, 위도, 경도, 실제 시도) 섬은 따로 시도로 세지 않고 실제 시도에 넣는다
    ("울릉도", 37.4845, 130.9057, "경상북도"), ("독도", 37.2412, 131.8648, "경상북도"), ("백령도", 37.9666, 124.6650, "인천광역시"),
    ("연평도", 37.6650, 125.6990, "인천광역시"), ("마라도", 33.1180, 126.2670, "제주특별자치도"), ("우도", 33.5040, 126.9550, "제주특별자치도"),
    ("흑산도", 34.6840, 125.4350, "전라남도"), ("거문도", 34.0280, 127.3080, "전라남도"), ("추자도", 33.9550, 126.3000, "제주특별자치도"),
    ("가거도", 34.0710, 125.1120, "전라남도"), ("덕적도", 37.2300, 126.1400, "인천광역시"), ("비금도", 34.7600, 125.9300, "전라남도"),
]


def sido_of(sido: str, sgg: str) -> str:
    if sido.startswith("전남광주"):
        return "광주광역시" if sgg in GWANGJU else "전라남도"
    return sido


def haversine_m(la1: float, ln1: float, la2: float, ln2: float) -> float:
    p = math.pi / 180
    h = math.sin((la2 - la1) * p / 2) ** 2 + math.cos(la1 * p) * math.cos(la2 * p) * math.sin((ln2 - ln1) * p / 2) ** 2
    return 2 * 6371008.8 * math.asin(math.sqrt(h))


def tier_of(walk_min: float):
    return next((t for t in (3, 10, 30) if walk_min <= t), None)


META: dict = {}


def version(base: str) -> dict:
    try:
        with urllib.request.urlopen(urllib.request.Request(f"{base}/version.json", headers={"User-Agent": "segwon-smoke", "Cache-Control": "no-cache"}), timeout=30) as r:
            return json.loads(r.read())
    except Exception as e:  # 예전 배포에는 version.json이 없다
        return {"commit": None, "error": str(e)[:100]}


def kinds(res: list) -> dict:
    """시군구 이름으로 도시(특별·광역시 구, 일반시)와 농어촌(군), 섬을 나눈다."""
    out = {"특별·광역시 구": 0, "시": 0, "군(농어촌)": 0, "섬": 0}
    for r in res:
        parts = r["name"].split()
        if parts[0] == "섬":
            out["섬"] += 1
        elif any(p.endswith("군") for p in parts[1:]):
            out["군(농어촌)"] += 1
        elif parts[0].endswith(("특별시", "광역시")):
            out["특별·광역시 구"] += 1
        else:
            out["시"] += 1
    return out


def check(d: dict, la: float, ln: float) -> list[str]:
    """API 응답이 화면에 그대로 쓰여도 되는지 검사한다. 문제 목록(빈 목록이면 유효)."""
    p: list[str] = []
    if d.get("data_date") != META.get("date"):
        p.append(f"data_date {d.get('data_date')} != meta {META.get('date')}")
    brands = d.get("brands") or []
    if {b["id"] for b in brands} != {b["id"] for b in META.get("brands", [])}:
        p.append(f"brands {len(brands)} != meta {len(META.get('brands', []))}")
    labels = {b["id"]: b["label"] for b in META.get("brands", [])}
    for b in brands:
        s, dist = b.get("store"), b.get("distance_m")
        if not s or dist is None:
            p.append(f"{b['id']}: 지점 없음")
            continue
        real = haversine_m(la, ln, s["lat"], s["lng"])
        if abs(real - dist) > 2 + real * 0.001:
            p.append(f"{b['id']}: 거리 {dist} != 좌표 계산 {real:.0f}")
        wm = dist * 1.3 / 67
        if abs(wm - b["walk_min"]) > 0.15:
            p.append(f"{b['id']}: 도보 {b['walk_min']} != {wm:.1f}")
        if b.get("tier") != tier_of(b["walk_min"]):  # 응답에 적힌 도보 분과 단계가 같은 말을 해야 한다
            p.append(f"{b['id']}: 단계 {b.get('tier')} != 도보 {b['walk_min']}분")
        if b.get("label") != labels.get(b["id"]):
            p.append(f"{b['id']}: 별칭 {b.get('label')}")
    want = sorted(b["label"] for b in brands if b.get("tier") in (3, 10))
    if sorted(d.get("segwon") or []) != want:
        p.append("segwon 목록이 3·10분 브랜드와 다름")
    if sorted(d.get("delivery") or []) != sorted(b["label"] for b in brands if b.get("tier") == 30):
        p.append("delivery 목록이 30분 브랜드와 다름")
    return p


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sangga", required=True)
    ap.add_argument("--base", default="https://segwon.kr")
    ap.add_argument("--per", type=int, default=12)
    ap.add_argument("--seed", type=int, default=20261207)
    a = ap.parse_args()
    with urllib.request.urlopen(urllib.request.Request(f"{a.base}/data/meta.json", headers={"User-Agent": "segwon-smoke"}), timeout=30) as r:
        META.update(json.loads(r.read()))
    ver_before = version(a.base)
    rnd = random.Random(a.seed)
    pool: dict[str, list] = {}
    for f in glob.glob(os.path.join(a.sangga, "*.csv")):
        with open(f, encoding="utf-8-sig", newline="") as fh:
            r = csv.reader(fh)
            next(r)
            for i, row in enumerate(r):
                if i % 50:  # 표본만
                    continue
                try:
                    pool.setdefault(sido_of(row[12], row[14]), []).append((float(row[38]), float(row[37]), row[14]))
                except (ValueError, IndexError):
                    pass
    pts = []
    for sido in sorted(pool):
        for la, ln, sgg in rnd.sample(pool[sido], a.per):
            pts.append((f"{sido} {sgg}", la + rnd.uniform(-0.018, 0.018), ln + rnd.uniform(-0.022, 0.022), sido))
    pts += [(f"섬 {n}", la, ln, sd) for n, la, ln, sd in ISLANDS]

    def hit(p):
        name, la, ln, sido = p
        url = f"{a.base}/api/segwon?lat={la:.6f}&lng={ln:.6f}"
        t = time.time()
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "segwon-smoke"}), timeout=30) as r:
                d = json.loads(r.read())
            ms = (time.time() - t) * 1000
            problems = check(d, la, ln)
            near = min((b for b in d["brands"] if b["distance_m"] is not None), key=lambda b: b["distance_m"], default=None)
            return {"name": name, "sido": sido, "lat": la, "lng": ln, "ok": not problems, "problems": problems[:5], "ms": round(ms),
                    "server_ms": d.get("took_ms"), "segwon": len(d.get("segwon", [])),
                    "nearest_any_m": near["distance_m"] if near else None,
                    "nearest_store": near["store"]["name"] if near else None}
        except Exception as e:  # 오류도 기록
            return {"name": name, "sido": sido, "lat": la, "lng": ln, "ok": False, "ms": round((time.time() - t) * 1000), "error": str(e)[:200]}

    with ThreadPoolExecutor(6) as ex:
        res = list(ex.map(hit, pts))
    ver_after = version(a.base)
    ok = [r for r in res if r["ok"]]
    bad = [r for r in res if not r["ok"]]
    ms = sorted(r["ms"] for r in ok)
    srv = sorted(r["server_ms"] for r in ok if r.get("server_ms") is not None)
    q = lambda xs, p: xs[min(len(xs) - 1, int(len(xs) * p))] if xs else None  # noqa: E731
    now = dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).strftime("%Y-%m-%d %H:%M KST")
    sidos = sorted({r["sido"] for r in res})
    summary = {
        "at": now, "base": a.base, "points": len(res), "ok": len(ok), "errors": len(bad), "sido": len(sidos),
        "ms_p50": q(ms, 0.5), "ms_p95": q(ms, 0.95), "ms_max": ms[-1] if ms else None,
        "server_ms_p50": q(srv, 0.5), "server_ms_p95": q(srv, 0.95),
        "segwon_zero": sum(1 for r in ok if r["segwon"] == 0),
        "deploy_commit": ver_before.get("commit"), "deploy_same_during_run": ver_before.get("commit") == ver_after.get("commit"),
        "deploy_version": ver_before,
    }
    os.makedirs(os.path.join(ROOT, "state"), exist_ok=True)
    lines = [
        "# 전국 무작위 좌표 시험",
        "",
        f"- 시각: {now} · 대상: `{a.base}/api/segwon`",
        f"- 운영 배포: commit `{ver_before.get('commit')}` (`{a.base}/version.json`, 시험 전후 "
        f"{'같음' if summary['deploy_same_during_run'] else '바뀜: ' + str(ver_after.get('commit'))}) · 데이터 commit `{ver_before.get('data_commit')}`",
        f"- 좌표: 17개 시도 × {a.per}곳(업소 좌표 ±2km 흔듦, 도시·농어촌) + 섬 {len(ISLANDS)}곳 = **{len(res)}곳**, "
        f"섬은 실제 시도에 넣어 시도 {len(sidos)}개",
        f"- 결과: 성공 **{len(ok)}** · 오류 **{len(bad)}** · 10분 안 세권 0개인 곳 {summary['segwon_zero']}곳",
        f"- 응답 시간(클라이언트, 맥미니→Cloudflare): p50 {summary['ms_p50']}ms · p95 {summary['ms_p95']}ms · 최대 {summary['ms_max']}ms",
        f"- 서버 계산 시간: p50 {summary['server_ms_p50']}ms · p95 {summary['server_ms_p95']}ms",
        "",
        "- 유효성 검사(좌표마다): 데이터 기준일이 meta와 같음, 브랜드 전부 응답, 지점 좌표로 다시 잰 거리 = 응답 거리, "
        "도보 분 = 거리×1.3÷67, 단계(3·10·30분)와 세권·배달 추정 목록이 거리와 일치, 별칭이 사전과 같음.",
        f"- 데이터 기준일 {META.get('date')} · 브랜드 {len(META.get('brands', []))}개",
        f"- 고유 좌표 {len({(round(r['lat'], 5), round(r['lng'], 5)) for r in res})}개 · 지역 유형: "
        + " · ".join(f"{k} {v}곳" for k, v in kinds(res).items()),
        f"- 원시 결과: [`docs/SMOKE.json`](SMOKE.json)(이 문서와 같은 실행, 좌표별 응답 시간·문제 목록) · 실행: "
        f"`python pipeline/smoke.py --sangga <상가정보 CSV 폴더> --seed {a.seed}`",
        "",
        "## 시도별",
        "",
        "| 시도 | 좌표 | 그중 섬 | 유효 | 오류 | 응답 p50 | 응답 최대 | 세권 0 | 세권 수 중앙값 |",
        "|---|--:|--:|--:|--:|--:|--:|--:|--:|",
    ]
    groups: dict[str, list] = {}
    for r in res:
        groups.setdefault(r["sido"], []).append(r)
    for g, rs in sorted(groups.items()):
        good = [r for r in rs if r["ok"]]
        gm = sorted(r["ms"] for r in good)
        sw = sorted(r["segwon"] for r in good)
        isl = sum(1 for r in rs if r["name"].startswith("섬"))
        lines.append(f"| {g} | {len(rs)} | {isl} | {len(good)} | {len(rs) - len(good)} | {q(gm, 0.5)}ms | {gm[-1] if gm else '-'}ms | "
                     f"{sum(1 for r in good if r['segwon'] == 0)} | {q(sw, 0.5)} |")
        summary.setdefault("by_sido", {})[g] = {"points": len(rs), "islands": isl, "ok": len(good), "ms_p50": q(gm, 0.5)}
    lines += [
        "",
        "## 좌표별",
        "",
        "| 지역 | 시도 | 좌표 | 세권 수 | 가장 가까운 지점 | 거리 | 응답 |",
        "|---|---|---|--:|---|--:|--:|",
    ]
    for r in res:
        near = "-" if r.get("nearest_any_m") is None else f"{r['nearest_any_m']:,}m"
        lines.append(f"| {r['name']} | {r['sido']} | {r['lat']:.4f}, {r['lng']:.4f} | {r.get('segwon', '오류')} | {r.get('nearest_store') or '-'} | {near} | {r['ms']}ms |")
    open(os.path.join(ROOT, "docs", "SMOKE.md"), "w", encoding="utf-8").write("\n".join(lines) + "\n")
    summary["kinds"] = kinds(res)
    for path in (os.path.join(ROOT, "state", "smoke.json"), os.path.join(ROOT, "docs", "SMOKE.json")):
        with open(path, "w", encoding="utf-8") as fh:
            json.dump({"summary": summary, "results": res}, fh, ensure_ascii=False, indent=1)
    print(json.dumps(summary, ensure_ascii=False))
    for r in bad[:10]:
        print("BAD", r)
    raise SystemExit(1 if bad else 0)


if __name__ == "__main__":
    main()

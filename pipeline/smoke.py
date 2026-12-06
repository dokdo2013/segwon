"""운영 API에 전국 무작위 좌표를 넣어 모두 결과가 오는지와 응답 시간을 잰다.

좌표: 17개 시도마다 상가정보 업소 좌표를 무작위로 고르고 ±2km 흔든 점(도시·농어촌) + 섬 고정점.
사용: python3 pipeline/smoke.py --sangga DIR --base https://segwon.kr [--per 12]
결과: docs/SMOKE.md, state/smoke.json. 오류가 하나라도 있으면 exit 1.
"""
from __future__ import annotations

import argparse
import csv
import datetime as dt
import glob
import json
import os
import random
import statistics
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GWANGJU = {"광산구", "남구", "동구", "북구", "서구"}
ISLANDS = [
    ("울릉도", 37.4845, 130.9057), ("독도", 37.2412, 131.8648), ("백령도", 37.9666, 124.6650),
    ("연평도", 37.6650, 125.6990), ("마라도", 33.1180, 126.2670), ("우도", 33.5040, 126.9550),
    ("흑산도", 34.6840, 125.4350), ("거문도", 34.0280, 127.3080), ("추자도", 33.9550, 126.3000),
    ("가거도", 34.0710, 125.1120), ("덕적도", 37.2300, 126.1400), ("비금도", 34.7600, 125.9300),
]


def sido_of(sido: str, sgg: str) -> str:
    if sido.startswith("전남광주"):
        return "광주광역시" if sgg in GWANGJU else "전라남도"
    return sido


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sangga", required=True)
    ap.add_argument("--base", default="https://segwon.kr")
    ap.add_argument("--per", type=int, default=12)
    ap.add_argument("--seed", type=int, default=20261207)
    a = ap.parse_args()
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
            pts.append((f"{sido} {sgg}", la + rnd.uniform(-0.018, 0.018), ln + rnd.uniform(-0.022, 0.022)))
    pts += [(f"섬 {n}", la, ln) for n, la, ln in ISLANDS]

    def hit(p):
        name, la, ln = p
        url = f"{a.base}/api/segwon?lat={la:.6f}&lng={ln:.6f}"
        t = time.time()
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "segwon-smoke"}), timeout=30) as r:
                d = json.loads(r.read())
            ms = (time.time() - t) * 1000
            ok = len(d.get("brands", [])) > 0 and all(b["store"] for b in d["brands"] if b["id"])
            return {"name": name, "lat": la, "lng": ln, "ok": ok, "ms": round(ms), "server_ms": d.get("took_ms"),
                    "segwon": len(d.get("segwon", [])), "nearest_any_m": min((b["distance_m"] for b in d["brands"] if b["distance_m"] is not None), default=None)}
        except Exception as e:  # 오류도 기록
            return {"name": name, "lat": la, "lng": ln, "ok": False, "ms": round((time.time() - t) * 1000), "error": str(e)[:200]}

    with ThreadPoolExecutor(6) as ex:
        res = list(ex.map(hit, pts))
    ok = [r for r in res if r["ok"]]
    bad = [r for r in res if not r["ok"]]
    ms = sorted(r["ms"] for r in ok)
    srv = sorted(r["server_ms"] for r in ok if r.get("server_ms") is not None)
    q = lambda xs, p: xs[min(len(xs) - 1, int(len(xs) * p))] if xs else None  # noqa: E731
    now = dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).strftime("%Y-%m-%d %H:%M KST")
    sidos = sorted({r["name"].split()[0] for r in res if not r["name"].startswith("섬")})
    summary = {
        "at": now, "base": a.base, "points": len(res), "ok": len(ok), "errors": len(bad), "sido": len(sidos),
        "ms_p50": q(ms, 0.5), "ms_p95": q(ms, 0.95), "ms_max": ms[-1] if ms else None,
        "server_ms_p50": q(srv, 0.5), "server_ms_p95": q(srv, 0.95),
        "segwon_zero": sum(1 for r in ok if r["segwon"] == 0),
    }
    os.makedirs(os.path.join(ROOT, "state"), exist_ok=True)
    json.dump({"summary": summary, "results": res}, open(os.path.join(ROOT, "state", "smoke.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    lines = [
        "# 전국 무작위 좌표 시험",
        "",
        f"- 시각: {now} · 대상: `{a.base}/api/segwon`",
        f"- 좌표: {len(sidos)}개 시도 × {a.per}곳(업소 좌표 ±2km 흔듦, 도시·농어촌) + 섬 {len(ISLANDS)}곳 = **{len(res)}곳**",
        f"- 결과: 성공 **{len(ok)}** · 오류 **{len(bad)}** · 10분 안 세권 0개인 곳 {summary['segwon_zero']}곳",
        f"- 응답 시간(클라이언트, 맥미니→Cloudflare): p50 {summary['ms_p50']}ms · p95 {summary['ms_p95']}ms · 최대 {summary['ms_max']}ms",
        f"- 서버 계산 시간: p50 {summary['server_ms_p50']}ms · p95 {summary['server_ms_p95']}ms",
        "",
        "| 지역 | 좌표 | 세권 수 | 가장 가까운 지점 | 응답 |",
        "|---|---|--:|--:|--:|",
    ]
    for r in res:
        near = "-" if r.get("nearest_any_m") is None else f"{r['nearest_any_m']:,}m"
        lines.append(f"| {r['name']} | {r['lat']:.4f}, {r['lng']:.4f} | {r.get('segwon', '오류')} | {near} | {r['ms']}ms |")
    open(os.path.join(ROOT, "docs", "SMOKE.md"), "w", encoding="utf-8").write("\n".join(lines) + "\n")
    print(json.dumps(summary, ensure_ascii=False))
    for r in bad[:10]:
        print("BAD", r)
    raise SystemExit(1 if bad else 0)


if __name__ == "__main__":
    main()

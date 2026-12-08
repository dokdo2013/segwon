"""완료 기준을 공개 주소만으로 다시 센다(토큰·로컬 데이터 불필요, 표준 라이브러리만).

- 운영 배포: https://segwon.kr/version.json 의 commit 이 GitHub main 과 같은지
- 브랜드: 운영 meta.json 브랜드 수·지점 수, data 브랜치(배포된 data_commit)의 state/coverage.json 수록률
- 좌표: docs/SMOKE.json 의 고정 좌표 216곳을 운영 /api/segwon 에 다시 넣고 응답 유효성(smoke.check)·시도별 수
- 갱신·폐점: 배포 commit 의 data.yml cron, build.py CLOSE_AFTER 규칙

사용: python3 pipeline/audit.py [--base https://segwon.kr]
마지막 줄은 요약 JSON. 기준 하나라도 어긋나면 exit 1.
"""
from __future__ import annotations

import argparse
import collections
import json
import os
import re
import statistics
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import smoke  # noqa: E402

REPO = "dokdo2013/segwon"
UA = {"User-Agent": "segwon-audit", "Cache-Control": "no-cache"}
ISLAND_SIDO = {"울릉도": "경상북도", "독도": "경상북도", "백령도": "인천광역시", "연평도": "인천광역시", "덕적도": "인천광역시",
               "마라도": "제주특별자치도", "우도": "제주특별자치도", "추자도": "제주특별자치도",
               "흑산도": "전라남도", "거문도": "전라남도", "가거도": "전라남도", "비금도": "전라남도"}
SIDO17 = {"서울특별시", "부산광역시", "대구광역시", "인천광역시", "광주광역시", "대전광역시", "울산광역시", "세종특별자치시", "경기도",
          "강원특별자치도", "충청북도", "충청남도", "전북특별자치도", "전라남도", "경상북도", "경상남도", "제주특별자치도"}


def get(url: str, raw: bool = False):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
        b = r.read()
    return b.decode("utf-8") if raw else json.loads(b)


def gh_raw(ref: str, path: str, raw: bool = False):
    return get(f"https://raw.githubusercontent.com/{REPO}/{ref}/{path}", raw)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="https://segwon.kr")
    a = ap.parse_args()
    fails: list[str] = []
    out: dict = {}

    # 1·2) 배포 식별
    ver = get(f"{a.base}/version.json")
    main_sha = get(f"https://api.github.com/repos/{REPO}/commits/main")["sha"]
    commit = ver.get("commit")
    out["deploy"] = {"version_commit": commit, "github_main": main_sha, "same": commit == main_sha,
                     "data_commit": ver.get("data_commit"), "data_date": ver.get("data_date"), "run_id": ver.get("run_id")}
    print(f"[배포] {a.base}/version.json commit={commit} · GitHub main={main_sha} · 같음={commit == main_sha} · data_commit={ver.get('data_commit')}")
    if commit != main_sha:
        fails.append("운영 commit != main")

    # 3) 브랜드·수록률
    meta = get(f"{a.base}/data/meta.json")
    smoke.META.update(meta)
    stores = sum(b["count"] for b in meta["brands"])
    with_stores = [b for b in meta["brands"] if b["count"] > 0]
    cov = gh_raw(ver["data_commit"], "state/coverage.json")
    mb = {b["id"]: b for b in meta["brands"]}
    same_counts = all(mb[r["id"]]["count"] == r["ours"] for r in cov["brands"] if r["id"] in mb)
    pub = [r for r in cov["brands"] if (r.get("public") or 0) > 0 and r.get("recall_public") is not None]
    rec = [r["recall_public"] for r in pub]
    ge80 = sum(x >= 0.8 for x in rec)
    out["brands"] = {"meta_brands": len(meta["brands"]), "with_stores": len(with_stores), "stores": stores, "date": meta["date"],
                     "public_compared": len(pub), "public_ge80": ge80, "public_median": round(statistics.median(rec), 3),
                     "coverage_counts_match_meta": same_counts,
                     "below80": {r["name"]: round(r["recall_public"], 2) for r in pub if r["recall_public"] < 0.8},
                     "not_compared": [r["name"] for r in cov["brands"] if r not in pub]}
    print(f"[브랜드] 운영 meta {len(meta['brands'])}개(지점 있는 브랜드 {len(with_stores)}) · 지점 {stores:,} · 기준일 {meta['date']}")
    print(f"[수록률] data@{ver['data_commit'][:7]} coverage.json: 공공 상가정보 대조 {len(pub)}개 중 80%+ {ge80}개 · 중앙값 {statistics.median(rec) * 100:.1f}% · 수록 수=운영 meta {same_counts}")
    if len(with_stores) < 50 or not same_counts:
        fails.append("브랜드 50개 미만 또는 수록 수 불일치")

    # 5) 좌표
    pts = gh_raw(main_sha, "docs/SMOKE.json")["results"]

    def hit(p):
        url = f"{a.base}/api/segwon?lat={p['lat']:.6f}&lng={p['lng']:.6f}"
        t = time.time()
        try:
            d = get(url)
            return {**p, "ms": round((time.time() - t) * 1000), "problems": smoke.check(d, p["lat"], p["lng"]), "error": None}
        except Exception as e:  # 오류도 센다
            return {**p, "ms": round((time.time() - t) * 1000), "problems": [], "error": str(e)[:120]}

    with ThreadPoolExecutor(6) as ex:
        res = list(ex.map(hit, pts))
    uniq = {(round(r["lat"], 6), round(r["lng"], 6)) for r in res}
    inside = [r for r in res if 32.9 <= r["lat"] <= 38.9 and 124.0 <= r["lng"] <= 132.1]
    good = [r for r in res if not r["error"] and not r["problems"]]

    def sido(r):
        if r.get("sido"):
            return r["sido"]
        p = r["name"].split()
        return ISLAND_SIDO.get(p[1], p[1]) if p[0] == "섬" else p[0]

    by = collections.Counter(sido(r) for r in good)
    ms = sorted(r["ms"] for r in good)
    out["points"] = {"rows": len(res), "unique": len(uniq), "in_korea_bbox": len(inside), "valid": len(good),
                     "errors": sum(1 for r in res if r["error"]), "invalid": sum(1 for r in res if r["problems"]),
                     "sido": len(by), "all_17": set(by) == SIDO17, "by_sido": dict(sorted(by.items())),
                     "islands": sum(1 for r in good if r["name"].startswith("섬")),
                     "gun": sum(1 for r in good if any(x.endswith("군") for x in r["name"].split()[1:])),
                     "ms_p50": ms[len(ms) // 2] if ms else None, "ms_p95": ms[int(len(ms) * 0.95)] if ms else None}
    print(f"[좌표] {len(res)}곳(고유 {len(uniq)}, 국내 범위 {len(inside)}) → 유효 {len(good)} · 오류 {out['points']['errors']} · 유효성 문제 {out['points']['invalid']}")
    print(f"[좌표] 시도 {len(by)}개(17개 모두 {set(by) == SIDO17}) · 군 {out['points']['gun']} · 섬 {out['points']['islands']} · 응답 p50 {out['points']['ms_p50']}ms p95 {out['points']['ms_p95']}ms")
    if len(good) < 200 or set(by) != SIDO17 or len(good) != len(res):
        fails.append("좌표 시험 미달")
    for r in [r for r in res if r["error"] or r["problems"]][:5]:
        print("  BAD", r["name"], r["error"] or r["problems"][:2])

    # 6) 갱신·폐점 규칙(배포 commit 의 코드)
    wf = gh_raw(commit, ".github/workflows/data.yml", raw=True)
    bp = gh_raw(commit, "pipeline/build.py", raw=True)
    # 정기 실행: Cloudflare Workers Cron(workers/refresh-cron)이 data.yml 을 workflow_dispatch 로 시작한다
    wt = gh_raw(commit, "workers/refresh-cron/wrangler.toml", raw=True) or ""
    wk = gh_raw(commit, "workers/refresh-cron/worker.js", raw=True) or ""
    m = re.search(r'crons\s*=\s*\[\s*"([^"]+)"', wt)
    cron = m if (m and "workflow_dispatch" in wf and "data.yml" in wk and "dispatches" in wk) else None
    close = bool(re.search(r"^CLOSE_AFTER = 3", bp, re.M)) and '"closed" if r["miss"] >= CLOSE_AFTER else "suspect"' in bp
    out["refresh"] = {"cron": cron.group(1) if cron else None, "close_after_3": close}
    print(f"[갱신·폐점] Workers cron(→ data.yml workflow_dispatch)={out['refresh']['cron']} · build.py miss≥1 suspect, miss≥3 closed 규칙={close}")
    if not cron or not close:
        fails.append("갱신·폐점 규칙 없음")

    out["fails"] = fails
    print(json.dumps(out, ensure_ascii=False))
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()

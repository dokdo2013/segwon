"""브랜드별 전국 지점을 카카오맵 웹 검색으로 모은다.

검색어 하나는 최대 약 500건만 주므로, 전국 검색이 잘리면 시군구로, 시군구도 잘리면 읍면동으로 나눈다.
결과: data/raw/kakao/<brand>.jsonl (지점 한 줄씩, confirmid 기준 중복 제거)

사용: python3 pipeline/collect.py [--brands id1,id2] [--workers 6] [--region-workers 3]
(--region-workers: 한 브랜드 안에서 시군구 검색을 동시에 돈다. 큰 브랜드(편의점) 수집 시간을 줄인다)
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(__file__))
import kakao  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "raw", "kakao")
TRUNC = kakao.PAGE_SIZE * kakao.MAX_PAGES - kakao.PAGE_SIZE  # 이만큼 받으면 잘렸다고 본다

SIDO_SHORT = {
    "서울특별시": "서울", "부산광역시": "부산", "대구광역시": "대구", "인천광역시": "인천",
    "대전광역시": "대전", "울산광역시": "울산", "세종특별자치시": "세종", "경기도": "경기",
    "강원특별자치도": "강원", "충청북도": "충북", "충청남도": "충남", "전북특별자치도": "전북",
    "경상북도": "경북", "경상남도": "경남", "제주특별자치도": "제주",
}
GWANGJU_GU = {"광산구", "남구", "동구", "북구", "서구"}
BAD_CATE = {"주차장", "기업", "자동차정비", "어린이집", "무역업,중개업", "소프트웨어", "물류,유통", "사무실",
            "전기차 충전소", "화장실", "교차로", "푸드코트", "물류센터", "안경,렌즈", "약국", "주유소"}
BAD_NAME = ("주차장", "주차타워", "물류센터", "본사", "사무소", "입구", "출구", "ATM", "충전소", "하역장", "교차로", "푸드코트")


def region_prefix(sido: str, sgg: str) -> str:
    if sido.startswith("전남광주"):
        return ("광주 " if sgg in GWANGJU_GU else "전남 ") + sgg
    return f"{SIDO_SHORT.get(sido, sido)} {sgg}"


def keep(place: dict) -> bool:
    if place.get("last_cate_name") in BAD_CATE:
        return False
    name = place.get("name", "")
    return not any(w in name for w in BAD_NAME)


def slim(p: dict) -> dict:
    return {
        "id": str(p.get("confirmid")),
        "name": p.get("name"),
        "lat": round(float(p.get("lat")), 6),
        "lng": round(float(p.get("lon")), 6),
        "addr": p.get("new_address_disp") or p.get("new_address") or p.get("address_disp") or p.get("address"),
        "jibun": p.get("address"),
        "brand": p.get("brandName"),
        "cate": p.get("last_cate_name"),
    }


class Collector:
    def __init__(self, brand: dict, regions: dict, delay: float, log, region_workers: int = 1):
        self.b = brand
        self.m = kakao.BrandMatcher(brand)
        self.regions = regions
        self.delay = delay
        self.found: dict[str, dict] = {}
        self.requests = 0
        self.truncated_leaf = []
        self.log = log
        self.region_workers = max(1, region_workers)
        self._lock = threading.Lock()

    def run_query(self, q: str):
        places, total = kakao.search_all(q, delay=self.delay)
        hits = [slim(p) for p in places if self.m.match(p) and keep(p)]
        with self._lock:
            self.requests += max(1, (len(places) + kakao.PAGE_SIZE - 1) // kakao.PAGE_SIZE)
            for h in hits:
                self.found[h["id"]] = h
        return len(places), total, len(places) >= TRUNC

    def run(self):
        q = self.b["query"]
        n, total, trunc = self.run_query(q)
        if n < TRUNC:
            return
        def sgg_job(item):
            pre, dongs = item
            n, _, _ = self.run_query(f"{pre} {q}")
            if n >= TRUNC:
                for dong in dongs:
                    n2, _, _ = self.run_query(f"{pre} {dong} {q}")
                    if n2 >= TRUNC:
                        with self._lock:
                            self.truncated_leaf.append(f"{pre} {dong}")

        jobs = [(region_prefix(sido, sgg), dongs) for sido, sggs in self.regions.items() for sgg, dongs in sggs.items()]
        with ThreadPoolExecutor(self.region_workers) as ex:
            list(ex.map(sgg_job, jobs))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--brands", default="")
    ap.add_argument("--workers", type=int, default=6)
    ap.add_argument("--delay", type=float, default=0.2)
    ap.add_argument("--region-workers", type=int, default=1)
    a = ap.parse_args()
    brands = json.load(open(os.path.join(ROOT, "pipeline", "brands.json"), encoding="utf-8"))
    regions = json.load(open(os.path.join(ROOT, "pipeline", "regions.json"), encoding="utf-8"))
    if a.brands:
        want = set(a.brands.split(","))
        brands = [b for b in brands if b["id"] in want]
    os.makedirs(OUT, exist_ok=True)
    lock = threading.Lock()

    def log(*x):
        with lock:
            print(*x, flush=True)

    def one(b):
        t = time.time()
        c = Collector(b, regions, a.delay, log, a.region_workers)
        try:
            c.run()
        except Exception as e:  # 한 브랜드가 실패해도 다른 브랜드는 계속
            log(f"FAIL {b['id']}: {e}")
            # 지난 수집 파일이 남아 있으면 '이번에 봤다'로 잘못 처리되므로 지운다(build가 원장을 그대로 둔다)
            stale = os.path.join(OUT, f"{b['id']}.jsonl")
            if os.path.exists(stale):
                os.remove(stale)
            return b["id"], None
        rows = sorted(c.found.values(), key=lambda r: r["id"])
        tmp = os.path.join(OUT, f"{b['id']}.jsonl.tmp")
        with open(tmp, "w", encoding="utf-8") as f:
            for r in rows:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")
        os.replace(tmp, os.path.join(OUT, f"{b['id']}.jsonl"))
        log(f"OK {b['id']} stores={len(rows)} req={c.requests} truncated={len(c.truncated_leaf)} {time.time()-t:.0f}s")
        return b["id"], len(rows)

    with ThreadPoolExecutor(a.workers) as ex:
        res = list(ex.map(one, brands))
    fails = [i for i, n in res if n is None]
    print("DONE", len(res) - len(fails), "ok", "fail:", ",".join(fails), flush=True)
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()

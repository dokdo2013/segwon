"""정적 데이터(public/data)가 정확한지 검사한다.

무작위 점마다 (1) 웹과 같은 방식(반경 R 안 타일 + 큰 격자 후보)으로 브랜드별 최근접을 구하고
(2) 전체 지점을 다 훑은 정답과 비교한다. 하나라도 다르면 exit 1.

사용: python3 pipeline/verify.py [--n 3000]
"""
from __future__ import annotations

import argparse
import glob
import json
import math
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "public", "data")


def hav(lat1, lng1, lat2, lng2):
    p = math.pi / 180
    a = math.sin((lat2 - lat1) * p / 2) ** 2 + math.cos(lat1 * p) * math.cos(lat2 * p) * math.sin((lng2 - lng1) * p / 2) ** 2
    return 2 * 6371.0088 * math.asin(math.sqrt(a))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=3000)
    ap.add_argument("--seed", type=int, default=7)
    a = ap.parse_args()
    meta = json.load(open(os.path.join(DATA, "meta.json"), encoding="utf-8"))
    T, C = meta["tile"], meta["cell"]
    tiles = {}
    allpts = {}  # brand -> [(lat,lng)]
    for f in glob.glob(os.path.join(DATA, "t", "*.json")):
        k = os.path.basename(f)[:-5]
        d = json.load(open(f, encoding="utf-8"))
        tiles[k] = d
        for b, la, ln in zip(d["b"], d["la"], d["ln"]):
            allpts.setdefault(b, []).append((la, ln))
    s, w, n, e = meta["bbox"]
    rnd = random.Random(a.seed)
    bad = 0
    far_used = 0
    for _ in range(a.n):
        # 절반은 지점 근처(도시), 절반은 bbox 전체(농어촌·바다)
        if rnd.random() < 0.5 and allpts:
            b0 = rnd.choice(list(allpts))
            la0, ln0 = rnd.choice(allpts[b0])
            lat, lng = la0 + rnd.uniform(-0.05, 0.05), ln0 + rnd.uniform(-0.05, 0.05)
        else:
            lat, lng = rnd.uniform(s, n), rnd.uniform(w, e)
        r = T["r_km"]
        dlat = r / 111.32
        dlng = r / (111.32 * math.cos(math.radians(lat)))
        best = {}
        for ty in range(math.floor((lat - dlat) / T["lat"]), math.floor((lat + dlat) / T["lat"]) + 1):
            for tx in range(math.floor((lng - dlng) / T["lng"]), math.floor((lng + dlng) / T["lng"]) + 1):
                d = tiles.get(f"{ty}_{tx}")
                if not d:
                    continue
                for b, la, ln in zip(d["b"], d["la"], d["ln"]):
                    dist = hav(lat, lng, la, ln)
                    if dist < best.get(b, 1e18):
                        best[b] = dist
        cy, cx = math.floor(lat / C["lat"]), math.floor(lng / C["lng"])
        fpath = os.path.join(DATA, "f", f"{cy}_{cx}.json")
        far = json.load(open(fpath, encoding="utf-8")) if os.path.exists(fpath) else {}
        for b in allpts:
            if best.get(b, 1e18) <= r:
                continue
            cands = far.get(str(b), [])
            if cands:
                far_used += 1
            for c in cands:
                dist = hav(lat, lng, c[0], c[1])
                if dist < best.get(b, 1e18):
                    best[b] = dist
        for b, pts in allpts.items():
            truth = min(hav(lat, lng, la, ln) for la, ln in pts)
            got = best.get(b)
            if got is None or abs(got - truth) > 1e-6:
                bad += 1
                if bad <= 10:
                    print(f"MISMATCH ({lat:.5f},{lng:.5f}) brand={b} got={got} truth={truth:.4f}")
    print(f"points={a.n} brands={len(allpts)} far_lookups={far_used} mismatches={bad}")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()

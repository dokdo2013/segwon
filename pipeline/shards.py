"""정기 갱신 수집을 여러 GitHub Actions 작업으로 나눈다(작업마다 6시간 제한·다른 IP).

지난 데이터(data 브랜치 public/data/meta.json)의 브랜드별 지점 수를 무게로 써서 N개로 고르게 나눈다.
지점이 많은 브랜드(편의점)는 혼자 한 작업을 쓴다. 출력: GitHub Actions matrix JSON 한 줄.
사용: python3 pipeline/shards.py [--n 10] [--meta public/data/meta.json] [--brands id1,id2]
"""
from __future__ import annotations

import argparse
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def plan(ids: list[str], weight: dict[str, int], n: int) -> list[list[str]]:
    n = max(1, min(n, len(ids)))
    bins: list[tuple[int, list[str]]] = [(0, []) for _ in range(n)]
    for b in sorted(ids, key=lambda i: -weight.get(i, 500)):
        k = min(range(n), key=lambda j: bins[j][0])
        w, lst = bins[k]
        bins[k] = (w + max(1, weight.get(b, 500)), lst + [b])
    return [lst for _, lst in bins if lst]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=10)
    ap.add_argument("--meta", default=os.path.join(ROOT, "public", "data", "meta.json"))
    ap.add_argument("--brands", default="")
    a = ap.parse_args()
    ids = [b["id"] for b in json.load(open(os.path.join(ROOT, "pipeline", "brands.json"), encoding="utf-8"))]
    if a.brands:
        want = set(a.brands.split(","))
        ids = [i for i in ids if i in want]
    weight: dict[str, int] = {}
    if os.path.exists(a.meta):
        for b in json.load(open(a.meta, encoding="utf-8"))["brands"]:
            weight[b["id"]] = int(b.get("count") or 0)
    shards = plan(ids, weight, a.n)
    print(json.dumps({"include": [{"shard": i, "brands": ",".join(s)} for i, s in enumerate(shards)]}, ensure_ascii=False))


if __name__ == "__main__":
    main()

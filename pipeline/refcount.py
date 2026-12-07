"""수록률 측정용 참조 수를 모은다.

- kakao_total: 카카오맵에서 브랜드 검색어로 나오는 전체 장소 수(부속 장소가 섞여 실제 매장보다 많을 수 있다)
- public: 소상공인시장진흥공단 상가(상권)정보 CSV에서 상호명이 브랜드로 시작하는 업소 수(분기 갱신)

사용: python3 pipeline/refcount.py [--sangga DIR(상가정보 CSV 폴더)]
결과: pipeline/reference.json
"""
from __future__ import annotations

import argparse
import csv
import datetime as dt
import glob
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(__file__))
import kakao  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sangga", default="")
    a = ap.parse_args()
    brands = json.load(open(os.path.join(ROOT, "pipeline", "brands.json"), encoding="utf-8"))
    path = os.path.join(ROOT, "pipeline", "reference.json")
    ref = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {"brands": {}}
    today = dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).strftime("%Y-%m-%d")
    for b in brands:
        d = kakao.search_page(b["query"], 1)
        ref["brands"].setdefault(b["id"], {})["kakao_total"] = int(d.get("place_totalcount") or 0)
    ref["kakao_date"] = today
    if a.sangga:
        pats = {b["id"]: re.compile(b["re"]) for b in brands}
        cnt = {k: 0 for k in pats}
        files = glob.glob(os.path.join(a.sangga, "*.csv"))
        for f in files:
            with open(f, encoding="utf-8-sig", newline="") as fh:
                r = csv.reader(fh)
                next(r)
                for row in r:
                    n = kakao.norm(row[1])
                    for k, p in pats.items():
                        if p.search(n):
                            cnt[k] += 1
                            break
        for k, v in cnt.items():
            ref["brands"].setdefault(k, {})["public"] = v
        ref["public_source"] = os.path.basename(os.path.normpath(a.sangga)) or a.sangga
        eds = sorted({m.group(1) for f in files if (m := re.search(r"_(\d{6})\.csv$", f))})
        ref["public_edition"] = eds[-1] if eds else None
    json.dump(ref, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("ok", len(ref["brands"]))


if __name__ == "__main__":
    main()

"""브랜드별 수록률을 독립 출처(공공데이터 상가정보)와 대조해 잰다.

- recall: 상가정보에서 그 브랜드로 보이는 업소 중, 우리 원장에 같은 브랜드 지점이 200m 안에 있는 비율
  (상가정보에는 이미 문을 닫은 곳·좌표 오차가 섞여 있어 100%가 나올 수 없다. 낮은 쪽 추정치다)
- vs_kakao: 우리 지점 수 / 카카오 검색 총건수(총건수에는 부속 장소가 섞여 있어 역시 낮은 쪽 추정치다)

사용: python3 pipeline/coverage.py --sangga DIR   (상가정보 CSV로 다시 세고 pipeline/public_points.json.gz도 새로 쓴다, 분기마다)
      python3 pipeline/coverage.py                (커밋된 public_points.json.gz로 다시 센다, 주간 갱신마다)
결과: docs/COVERAGE.md, state/coverage.json
"""
from __future__ import annotations

import argparse
import csv
import glob
import gzip
import json
import os
import re
import sys

import numpy as np
from scipy.spatial import cKDTree

sys.path.insert(0, os.path.dirname(__file__))
import kakao  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KM_LAT = 111.32
COS = np.cos(np.radians(36.0))
NEAR_M = 200
STORE_BANDS = (100, 200, 300, 500, 1000)  # 참고용 지점 수 구간(주요 브랜드 정의 아님)


def sangga_edition(d: str) -> str | None:
    """상가정보 CSV 파일 이름 끝의 기준 연월(예: _202609.csv → 202609)."""
    eds = {m.group(1) for f in glob.glob(os.path.join(d, "*.csv")) if (m := re.search(r"_(\d{6})\.csv$", f))}
    return max(eds) if eds else None


def edition_text(ed: str | None) -> str:
    return f"{ed[:4]}년 {int(ed[4:])}월 기준(파일 `_{ed}.csv`)" if ed else "기준 연월 미기록"


def scan_sangga(d: str, brands: list) -> tuple[dict, dict]:
    """상가정보 CSV에서 브랜드로 보이는 업소 좌표를 모은다. (상호가 브랜드로 시작, 브랜드 이름 포함)"""
    anchored = {b["id"]: re.compile(b["re"]) for b in brands}
    loose = {b["id"]: re.compile(b["re"].lstrip("^")) for b in brands}
    pub_a: dict[str, list] = {k: [] for k in anchored}
    pub_l: dict[str, list] = {k: [] for k in anchored}
    for f in sorted(glob.glob(os.path.join(d, "*.csv"))):
        with open(f, encoding="utf-8-sig", newline="") as fh:
            r = csv.reader(fh)
            next(r)
            for row in r:
                try:
                    lng, lat = float(row[37]), float(row[38])
                except (ValueError, IndexError):
                    continue
                n = kakao.norm(row[1])
                for k in anchored:
                    if anchored[k].search(n):
                        pub_a[k].append((lat, lng))
                        break
                for k in loose:
                    if loose[k].search(n):
                        pub_l[k].append((lat, lng))
                        break
    return pub_a, pub_l


def proj(lat, lng):
    return np.stack([np.asarray(lng) * KM_LAT * COS, np.asarray(lat) * KM_LAT], axis=-1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sangga", default="")
    ap.add_argument("--points", default=os.path.join(ROOT, "pipeline", "public_points.json.gz"))
    a = ap.parse_args()
    brands = json.load(open(os.path.join(ROOT, "pipeline", "brands.json"), encoding="utf-8"))
    meta = json.load(open(os.path.join(ROOT, "public", "data", "meta.json"), encoding="utf-8"))
    ref_all = json.load(open(os.path.join(ROOT, "pipeline", "reference.json"), encoding="utf-8"))
    ref = ref_all["brands"]
    ours: dict[str, list] = {}
    for f in glob.glob(os.path.join(ROOT, "public", "data", "t", "*.json")):
        d = json.load(open(f, encoding="utf-8"))
        for b, la, ln in zip(d["b"], d["la"], d["ln"]):
            ours.setdefault(meta["brands"][b]["id"], []).append((la, ln))
    if a.sangga:
        pub_a, pub_l = scan_sangga(a.sangga, brands)
        edition = sangga_edition(a.sangga)
        with gzip.open(a.points, "wt", encoding="utf-8") as fh:
            json.dump({"edition": edition, "near_m": NEAR_M,
                       "anchored": {k: [[round(x, 6) for x in p] for p in v] for k, v in pub_a.items()},
                       "loose": {k: [[round(x, 6) for x in p] for p in v] for k, v in pub_l.items()}},
                      fh, ensure_ascii=False, separators=(",", ":"))
        source = os.path.basename(os.path.normpath(a.sangga))
    else:
        pts = json.load(gzip.open(a.points, "rt", encoding="utf-8"))
        edition = pts.get("edition")
        pub_a = {b["id"]: [tuple(p) for p in pts["anchored"].get(b["id"], [])] for b in brands}
        pub_l = {b["id"]: [tuple(p) for p in pts["loose"].get(b["id"], [])] for b in brands}
        source = os.path.basename(a.points)
    rows = []
    for b in brands:
        bid = b["id"]
        mine = ours.get(bid, [])
        pub, mode = pub_a[bid], "prefix"
        if len(pub) < 0.3 * max(1, len(mine)) and len(pub_l[bid]) > len(pub):
            pub, mode = pub_l[bid], "contains"
        recall = None
        if mine and len(pub) >= 20:
            tree = cKDTree(proj([p[0] for p in mine], [p[1] for p in mine]))
            d, _ = tree.query(proj([p[0] for p in pub], [p[1] for p in pub]), k=1)
            recall = float((d * 1000 <= NEAR_M).mean())
        kt = (ref.get(bid) or {}).get("kakao_total")
        rows.append({
            "id": bid, "name": b["name"], "label": b["label"], "category": b["category"], "ours": len(mine),
            "public": len(pub), "public_match": mode, "recall_public": recall,
            "kakao_total": kt, "vs_kakao": (len(mine) / kt) if kt else None,
        })
    kakao_date = ref_all.get("kakao_date")
    os.makedirs(os.path.join(ROOT, "state"), exist_ok=True)
    json.dump({"date": meta["date"], "sangga": source, "sangga_edition": edition,
               "kakao_date": kakao_date, "brands": rows},
              open(os.path.join(ROOT, "state", "coverage.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    def pct(x):
        return "-" if x is None else f"{x * 100:.0f}%"

    measured = [r for r in rows if r["recall_public"] is not None]
    hi = [r for r in measured if r["recall_public"] >= 0.8]
    total = sum(r["ours"] for r in rows)
    lines = [
        "# 수록 현황과 수록률",
        "",
        f"데이터 기준 {meta['date']} · 브랜드 {len(rows)}개 · 지점 {total:,}개.",
        "",
        "- **공공 대조 수록률**: 소상공인시장진흥공단 상가(상권)정보(분기 갱신)에서 그 브랜드로 보이는 업소 중, "
        f"우리 원장에 같은 브랜드 지점이 {NEAR_M}m 안에 있는 비율. 상가정보에는 폐업·좌표 오차·다른 업체가 섞여 있어 낮은 쪽 추정치입니다(표본 20곳 이상인 브랜드만).",
        "- **카카오 대비**: 우리 지점 수 ÷ 카카오맵 브랜드 검색 총건수. 총건수에 주차장·충전소 같은 부속 장소가 섞여 있어 역시 낮은 쪽 추정치입니다.",
        f"- 공공 대조를 잰 {len(measured)}개 브랜드 중 {len(hi)}개가 80% 이상"
        + (f", 중앙값 {pct(float(np.median([r['recall_public'] for r in measured])))}." if measured else "."),
        "",
        "## 출처와 기준일",
        "",
        f"- **수록**: 몇세권 원장(카카오맵 공개 웹 검색 수집), 데이터 기준 {meta['date']}. 운영 `/data/meta.json`의 브랜드별 `count`와 같은 값.",
        f"- **상가정보**: 소상공인시장진흥공단 상가(상권)정보 CSV(공공데이터포털, 분기 갱신) {edition_text(edition)}. "
        "상호명이 브랜드로 시작하는 업소 수이며 `pipeline/reference.json`의 `public`과 같다(\\* 표시 행만 '브랜드 이름 포함'으로 넓혀 센 수).",
        f"- **카카오 총건수**: 카카오맵 브랜드 검색 총건수, 집계일 {kakao_date or '-'}. `pipeline/reference.json`의 `kakao_total`.",
        "- **수록률**: 공공 대조 = 상가정보 업소 중 200m 안에 우리 지점이 있는 비율, 카카오 대비 = 수록 ÷ 카카오 총건수.",
        "",
        "| 세권 | 브랜드 | 수록 | 상가정보 | 공공 대조 | 카카오 총건수 | 카카오 대비 |",
        "|---|---|--:|--:|--:|--:|--:|",
    ]
    for r in rows:
        lines.append(
            f"| {r['label']} | {r['name']} | {r['ours']:,} | {r['public']:,}{'*' if r['public_match'] == 'contains' else ''} | "
            f"{pct(r['recall_public'])} | {r['kakao_total'] or '-':,} | {pct(r['vs_kakao'])} |"
            if isinstance(r["kakao_total"], int) else
            f"| {r['label']} | {r['name']} | {r['ours']:,} | {r['public']:,} | {pct(r['recall_public'])} | - | - |"
        )
    lines += [
        "",
        "## 주요 브랜드 판정: 미정",
        "",
        "목표에 '주요 브랜드'의 정의가 없다. 측정 결과를 본 뒤 기준을 고르면 사후 선별이 되므로 정하지 않았고, "
        "'주요 브랜드 수록률 80% 이상' 충족 여부는 **미정**이다. 아래는 판정이 아니라 참고용으로, 지점 수 구간마다 같은 방식으로 센 값이다.",
        "",
        "| 우리 지점 수 | 브랜드 | 공공 대조 측정 | 80% 이상 | 80% 미만 | 측정 못 함(상가 20곳 미만) |",
        "|---|--:|--:|--:|---|---|",
    ]
    for t in STORE_BANDS:
        sel = [r for r in rows if r["ours"] >= t]
        m = [r for r in sel if r["recall_public"] is not None]
        lines.append(
            f"| {t:,}개 이상 | {len(sel)} | {len(m)} | {sum(r['recall_public'] >= 0.8 for r in m)} | "
            + (", ".join(f"{r['name']} {pct(r['recall_public'])}" for r in m if r["recall_public"] < 0.8) or "없음") + " | "
            + (", ".join(f"{r['name']}({r['public']})" for r in sel if r["recall_public"] is None) or "없음") + " |"
        )
    lines += ["", "\\* 상호명이 브랜드로 시작하는 업소가 너무 적어 '브랜드 이름을 포함'으로 넓혀 센 수.", ""]
    # 브랜드별 한 줄 표(다른 도구에서 바로 읽도록) — 열마다 출처·기준일을 붙인다
    import csv as _csv
    with open(os.path.join(ROOT, "docs", "BRANDS.csv"), "w", newline="", encoding="utf-8") as fh:
        w = _csv.writer(fh)
        w.writerow(["brand_id", "brand", "label", "category", "ours_stores", "official_hq_count", "official_source", "official_date",
                    "public_denominator", "public_source", "public_date", "public_match", "recall_public", "denominator_state",
                    "kakao_search_total", "kakao_source", "kakao_date", "kakao_kind", "vs_kakao"])
        for r in rows:
            w.writerow([r["id"], r["name"], r["label"], r["category"], r["ours"], "", "", "",
                        r["public"], "소상공인시장진흥공단 상가(상권)정보 CSV", edition_text(edition), r["public_match"],
                        "" if r["recall_public"] is None else f"{r['recall_public']:.4f}",
                        "too_few" if r["recall_public"] is None else "measured",
                        r["kakao_total"] if r["kakao_total"] is not None else "", "카카오맵 브랜드 검색 총건수", kakao_date or "",
                        "search_hits(지점 수 아님)", "" if r["vs_kakao"] is None else f"{r['vs_kakao']:.4f}"])
    os.makedirs(os.path.join(ROOT, "docs"), exist_ok=True)
    open(os.path.join(ROOT, "docs", "COVERAGE.md"), "w", encoding="utf-8").write("\n".join(lines))
    for r in rows:
        print(f"{r['id']:14} ours={r['ours']:6} pub={r['public']:6} recall={pct(r['recall_public']):>5} vsK={pct(r['vs_kakao']):>5}")


if __name__ == "__main__":
    main()

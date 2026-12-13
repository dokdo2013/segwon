"""최신 행정동 경계 GeoJSON(vuski/admdongkor)을 파이프라인용 경량 포맷(pipeline/adm_20261001.json.gz)으로 변환한다.

출처:
  통계청 통계지리정보서비스(SGIS) 공공누리 제1유형 행정동 경계 가공
  (vuski/admdongkor, CC BY 4.0)

사용:
  python3 pipeline/prepare_adm.py --input /path/to/HangJeongDong_ver20261001.geojson \
      --version 2026-10-01 --output pipeline/adm_20261001.json.gz
"""
from __future__ import annotations

import argparse
import gzip
import json
import os
import re
import sys

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SI_GU_RE = re.compile(r"(?<=[가-힣]시)(?=[가-힣]+구$)")


def fmt_sgg(sgg: str) -> str:
    """'화성시동탄구' → '화성시 동탄구'처럼 읽기 좋게 띄운다."""
    return SI_GU_RE.sub(" ", (sgg or "").strip())


def dp_simplify(ring: list[list[float]], tol: float) -> list[list[float]]:
    """닫힌 폴리곤 링에 Douglas-Peucker 단순화를 적용한다."""
    if len(ring) <= 4:
        return [[round(float(p[0]), 4), round(float(p[1]), 4)] for p in ring]
    pts = np.asarray(ring, dtype=np.float64)
    keep = np.zeros(len(pts), dtype=bool)
    keep[0] = True
    keep[-1] = True
    stack = [(0, len(pts) - 1)]
    tol2 = tol * tol
    while stack:
        a, b = stack.pop()
        if b - a <= 1:
            continue
        pa, pb = pts[a], pts[b]
        dx = pb[0] - pa[0]
        dy = pb[1] - pa[1]
        seg = pts[a + 1 : b]
        if dx == 0.0 and dy == 0.0:
            d2 = (seg[:, 0] - pa[0]) ** 2 + (seg[:, 1] - pa[1]) ** 2
        else:
            t = np.clip(((seg[:, 0] - pa[0]) * dx + (seg[:, 1] - pa[1]) * dy) / (dx * dx + dy * dy), 0.0, 1.0)
            px = pa[0] + t * dx
            py = pa[1] + t * dy
            d2 = (seg[:, 0] - px) ** 2 + (seg[:, 1] - py) ** 2
        idx = int(np.argmax(d2))
        if d2[idx] > tol2:
            mid = a + 1 + idx
            keep[mid] = True
            stack.append((a, mid))
            stack.append((mid, b))
    out = pts[keep]
    if len(out) < 4:
        out = pts[:4]
    res = [[round(float(x), 4), round(float(y), 4)] for x, y in out]
    if res[0] != res[-1]:
        res.append(res[0])
    return res


def ring_area_centroid(ring: list[list[float]]) -> tuple[float, float, float]:
    """단순 폴리곤 외곽선의 (절대 면적, 중심 경도, 중심 위도)를 구한다."""
    pts = np.asarray(ring, dtype=np.float64)
    if len(pts) < 4:
        return 0.0, float(pts[0, 0]), float(pts[0, 1])
    x0, y0 = pts[:-1, 0], pts[:-1, 1]
    x1, y1 = pts[1:, 0], pts[1:, 1]
    cross = x0 * y1 - x1 * y0
    area2 = float(np.sum(cross))
    if abs(area2) < 1e-12:
        return 0.0, float(np.mean(pts[:, 0])), float(np.mean(pts[:, 1]))
    cx = float(np.sum((x0 + x1) * cross) / (3.0 * area2))
    cy = float(np.sum((y0 + y1) * cross) / (3.0 * area2))
    return abs(area2) * 0.5, cx, cy


def convert(input_path: str, version: str, tol: float) -> dict:
    with open(input_path, encoding="utf-8") as f:
        geo = json.load(f)

    adms = []
    raw_v = 0
    simp_v = 0
    for idx, feat in enumerate(geo["features"]):
        props = feat["properties"]
        geom = feat["geometry"]
        polys_raw = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]

        spolys = []
        minx, miny, maxx, maxy = 999.0, 999.0, -999.0, -999.0
        best_area = -1.0
        rep_lng, rep_lat = 0.0, 0.0

        for poly in polys_raw:
            srings = []
            for r_i, ring in enumerate(poly):
                raw_v += len(ring)
                sr = dp_simplify(ring, tol)
                simp_v += len(sr)
                srings.append(sr)
                if r_i == 0:
                    xs = [pt[0] for pt in sr]
                    ys = [pt[1] for pt in sr]
                    minx = min(minx, min(xs))
                    maxx = max(maxx, max(xs))
                    miny = min(miny, min(ys))
                    maxy = max(maxy, max(ys))
                    area, cx, cy = ring_area_centroid(sr)
                    if area > best_area:
                        best_area = area
                        rep_lng, rep_lat = cx, cy
            spolys.append(srings)

        sido = (props.get("sidonm") or "").strip()
        sgg = fmt_sgg(props.get("sggnm") or "")
        adm_nm_raw = (props.get("adm_nm") or "").strip()
        dong = adm_nm_raw.split()[-1] if adm_nm_raw else ""
        nm = " ".join(v for v in (sido, sgg, dong) if v)

        adms.append({
            "i": idx,
            "cd": str(props.get("adm_cd2") or props.get("adm_cd") or idx),
            "nm": nm,
            "sido": sido,
            "sgg": sgg,
            "dong": dong,
            "lat": round(rep_lat, 5),
            "lng": round(rep_lng, 5),
            "bbox": [round(minx, 4), round(miny, 4), round(maxx, 4), round(maxy, 4)],
            "polys": spolys,
        })

    return {
        "version": version,
        "source": "통계청 SGIS(공공누리 제1유형) / 가공 vuski/admdongkor (CC BY 4.0)",
        "tol_deg": tol,
        "count": len(adms),
        "raw_vertices": raw_v,
        "simplified_vertices": simp_v,
        "adms": adms,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", required=True)
    ap.add_argument("--version", default="2026-10-01")
    ap.add_argument("--tol", type=float, default=0.00035)
    ap.add_argument("--output", default=os.path.join(ROOT, "pipeline", "adm_20261001.json.gz"))
    a = ap.parse_args()

    payload = convert(a.input, a.version, a.tol)
    tmp = a.output + ".tmp"
    os.makedirs(os.path.dirname(os.path.abspath(a.output)), exist_ok=True)
    with gzip.open(tmp, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, a.output)
    sz = os.path.getsize(a.output) / 1024
    print(
        f"OK adm={payload['count']} vertices={payload['raw_vertices']}->{payload['simplified_vertices']} "
        f"size={sz:.1f}KB -> {a.output}",
        flush=True,
    )


if __name__ == "__main__":
    sys.exit(main())

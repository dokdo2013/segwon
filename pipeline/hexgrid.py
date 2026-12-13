"""전국 스팟 구역 분할용 정육각형(Pointy-top) 격자 유틸리티.

도보 10분 세권 반경(R = 10 * 67 / 1.3 / 1000 ≈ 0.515385 km)을 외접 반경으로 쓰는
한국 표준 평면 투영(cos 36°) 위 정육각형 격자다.
- 외접 반경: 515.4m (도보 10분 세권 반경과 1:1 일치, H3 Res 8급)
- 내접 반경: 446.3m
- 인접 육각형 중심 간 거리: 892.7m
- 육각형 1칸 면적: 0.690 km² (도보 10분 원 넓이 0.834 km²의 83%)

프론트엔드(src/hex.ts)와 동일한 수식을 공유하므로 외부 C/WASM 패키지 없이
양쪽에서 (lat, lng) ↔ (q, r) 및 6개 꼭짓점 좌표를 정확히 일치시킬 수 있다.
"""
from __future__ import annotations

import math

import numpy as np

KM_LAT = 111.32
PROJ_LAT = 36.0
PROJ_COS = math.cos(math.radians(PROJ_LAT))
WALK_M_PER_MIN = 67.0
DETOUR = 1.3
SEGWON_RADIUS_KM = (10.0 * WALK_M_PER_MIN) / DETOUR / 1000.0  # 0.5153846... km
CHO_RADIUS_KM = (3.0 * WALK_M_PER_MIN) / DETOUR / 1000.0      # 0.1546154... km

HEX_RADIUS_KM = SEGWON_RADIUS_KM
HEX_SPACING_KM = math.sqrt(3.0) * HEX_RADIUS_KM               # ~0.89267 km
HEX_AREA_KM2 = 1.5 * math.sqrt(3.0) * HEX_RADIUS_KM * HEX_RADIUS_KM  # ~0.690 km²

SQRT3 = math.sqrt(3.0)
RING1_OFFSETS = ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1), (1, -1), (-1, 1))


def latlng_to_xy(lat, lng):
    lat_a = np.asarray(lat, dtype=np.float64)
    lng_a = np.asarray(lng, dtype=np.float64)
    return lng_a * KM_LAT * PROJ_COS, lat_a * KM_LAT


def xy_to_latlng(x, y):
    x_a = np.asarray(x, dtype=np.float64)
    y_a = np.asarray(y, dtype=np.float64)
    return y_a / KM_LAT, x_a / (KM_LAT * PROJ_COS)


def xy_to_hex(x, y, radius_km: float = HEX_RADIUS_KM):
    """평면 좌표(km) → pointy-top axial 정수 좌표 (q, r)."""
    x_a = np.asarray(x, dtype=np.float64)
    y_a = np.asarray(y, dtype=np.float64)
    q = (SQRT3 / 3.0 * x_a - (1.0 / 3.0) * y_a) / radius_km
    r = ((2.0 / 3.0) * y_a) / radius_km
    s = -q - r
    rq = np.round(q)
    rr = np.round(r)
    rs = np.round(s)
    dq = np.abs(rq - q)
    dr = np.abs(rr - r)
    ds = np.abs(rs - s)
    m1 = (dq > dr) & (dq > ds)
    m2 = (~m1) & (dr > ds)
    rq = np.where(m1, -rr - rs, rq)
    rr = np.where(m2, -rq - rs, rr)
    return rq.astype(np.int32), rr.astype(np.int32)


def latlng_to_hex(lat, lng, radius_km: float = HEX_RADIUS_KM):
    x, y = latlng_to_xy(lat, lng)
    return xy_to_hex(x, y, radius_km)


def hex_to_xy(q, r, radius_km: float = HEX_RADIUS_KM):
    q_a = np.asarray(q, dtype=np.float64)
    r_a = np.asarray(r, dtype=np.float64)
    x = radius_km * (SQRT3 * q_a + (SQRT3 / 2.0) * r_a)
    y = radius_km * (1.5 * r_a)
    return x, y


def hex_to_latlng(q, r, radius_km: float = HEX_RADIUS_KM):
    x, y = hex_to_xy(q, r, radius_km)
    return xy_to_latlng(x, y)


def hex_vertices_latlng(q: int, r: int, radius_km: float = HEX_RADIUS_KM) -> list[list[float]]:
    """단일 육각형의 6개 꼭짓점 [[lat, lng], ...] (pointy-top)."""
    cx, cy = hex_to_xy(q, r, radius_km)
    cx_f, cy_f = float(cx), float(cy)
    pts: list[list[float]] = []
    for i in range(6):
        ang = math.radians(60 * i - 30)
        vx = cx_f + radius_km * math.cos(ang)
        vy = cy_f + radius_km * math.sin(ang)
        pts.append([round(vy / KM_LAT, 6), round(vx / (KM_LAT * PROJ_COS), 6)])
    return pts


def hex_sample_offsets_km(radius_km: float = HEX_RADIUS_KM) -> list[tuple[float, float]]:
    """육각형 내부 탐색용 7개 오프셋(중심 + 6방향 반반경, km)."""
    out = [(0.0, 0.0)]
    sub = radius_km * 0.5
    for i in range(6):
        ang = math.radians(60 * i)
        out.append((sub * math.cos(ang), sub * math.sin(ang)))
    return out

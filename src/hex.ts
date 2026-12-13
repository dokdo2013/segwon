// 전국 스팟 구역 분할용 정육각형(Pointy-top) 격자. pipeline/hexgrid.py와 동일한 수식을 쓴다.
import { DETOUR, WALK_M_PER_MIN } from "./geo";

export const KM_LAT = 111.32;
export const PROJ_LAT = 36.0;
export const PROJ_COS = Math.cos((PROJ_LAT * Math.PI) / 180);
export const HEX_RADIUS_KM = (10 * WALK_M_PER_MIN) / DETOUR / 1000; // 약 0.515385km (도보 10분 반경)
export const HEX_SPACING_KM = Math.sqrt(3) * HEX_RADIUS_KM; // 약 0.8927km
export const HEX_AREA_KM2 = 1.5 * Math.sqrt(3) * HEX_RADIUS_KM * HEX_RADIUS_KM; // 약 0.690km²

const SQRT3 = Math.sqrt(3);

export function latlngToHex(lat: number, lng: number, radiusKm = HEX_RADIUS_KM): [number, number] {
  const x = lng * KM_LAT * PROJ_COS;
  const y = lat * KM_LAT;
  const q = ((SQRT3 / 3) * x - (1 / 3) * y) / radiusKm;
  const r = ((2 / 3) * y) / radiusKm;
  const s = -q - r;
  let rq = Math.round(q);
  let rr = Math.round(r);
  const rs = Math.round(s);
  const dq = Math.abs(rq - q);
  const dr = Math.abs(rr - r);
  const ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) {
    rq = -rr - rs;
  } else if (dr > ds) {
    rr = -rq - rs;
  }
  return [rq, rr];
}

export function hexToLatlng(q: number, r: number, radiusKm = HEX_RADIUS_KM): [number, number] {
  const x = radiusKm * (SQRT3 * q + (SQRT3 / 2) * r);
  const y = radiusKm * (1.5 * r);
  return [y / KM_LAT, x / (KM_LAT * PROJ_COS)];
}

/** Pointy-top 육각형의 6개 꼭짓점 [[lat, lng], ...]. */
export function hexVertices(q: number, r: number, radiusKm = HEX_RADIUS_KM): [number, number][] {
  const cx = radiusKm * (SQRT3 * q + (SQRT3 / 2) * r);
  const cy = radiusKm * (1.5 * r);
  const pts: [number, number][] = [];
  for (let i = 0; i < 6; i++) {
    const ang = ((60 * i - 30) * Math.PI) / 180;
    const vx = cx + radiusKm * Math.cos(ang);
    const vy = cy + radiusKm * Math.sin(ang);
    pts.push([vy / KM_LAT, vx / (KM_LAT * PROJ_COS)]);
  }
  return pts;
}

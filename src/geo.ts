// 거리·도보 시간·세권 판정. 화면과 시험이 같은 함수를 쓴다.

export const WALK_M_PER_MIN = 67; // 신호 대기를 넣은 보수적 보행 속도(약 4km/h)
export const DETOUR = 1.3; // 직선거리 → 실제 걷는 길 추정 배수

export type Tier = 3 | 10 | 30;
export const TIERS: Tier[] = [3, 10, 30];

export interface Meta {
  date: string;
  tile: { lat: number; lng: number; r_km: number };
  cell: { lat: number; lng: number };
  bbox: [number, number, number, number];
  tiles: string[];
  brands: BrandMeta[];
}

export interface BrandMeta {
  id: string;
  name: string;
  label: string;
  category: string;
  count: number;
  ref?: number | null;
  updated: string | null;
}

export interface Tile {
  b: number[];
  la: number[];
  ln: number[];
  n: string[];
  a: string[];
  s: number[];
}

/** 큰 격자 파일: 브랜드 번호 → [위도, 경도, 이름, 주소, 확인필요] 후보 */
export type FarCell = Record<string, [number, number, string, string, number][]>;

export interface Store {
  name: string;
  addr: string;
  lat: number;
  lng: number;
  suspect: boolean;
}

export interface BrandResult {
  brand: number;
  store: Store | null;
  km: number; // 직선거리
  walkMin: number; // 예상 도보 분
  tier: Tier | null;
  within: Record<Tier, number>; // 단계별 지점 수(반경 R 안에서 정확)
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const p = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * p) / 2) ** 2 +
    Math.cos(lat1 * p) * Math.cos(lat2 * p) * Math.sin(((lng2 - lng1) * p) / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.sqrt(a));
}

export function walkMinutes(km: number): number {
  return (km * 1000 * DETOUR) / WALK_M_PER_MIN;
}

export function tierOf(walkMin: number): Tier | null {
  for (const t of TIERS) if (walkMin <= t) return t;
  return null;
}

/** 단계 t분에 해당하는 직선 반경(km) */
export function tierRadiusKm(t: Tier): number {
  return (t * WALK_M_PER_MIN) / DETOUR / 1000;
}

export function inKorea(meta: Meta, lat: number, lng: number): boolean {
  const [s, w, n, e] = meta.bbox;
  return lat >= s && lat <= n && lng >= w && lng <= e;
}

/** 점 주변 반경 R(km) 안을 덮는 타일 키 */
export function tileKeys(meta: Meta, lat: number, lng: number): string[] {
  const r = meta.tile.r_km;
  const dlat = r / 111.32;
  const dlng = r / (111.32 * Math.cos((lat * Math.PI) / 180));
  const keys: string[] = [];
  for (let ty = Math.floor((lat - dlat) / meta.tile.lat); ty <= Math.floor((lat + dlat) / meta.tile.lat); ty++)
    for (let tx = Math.floor((lng - dlng) / meta.tile.lng); tx <= Math.floor((lng + dlng) / meta.tile.lng); tx++)
      keys.push(`${ty}_${tx}`);
  return keys;
}

export function cellKey(meta: Meta, lat: number, lng: number): string {
  return `${Math.floor(lat / meta.cell.lat)}_${Math.floor(lng / meta.cell.lng)}`;
}

/** 브랜드별 최근접 지점. 반경 R 안은 타일로, 그 밖은 큰 격자 후보로 정확히 찾는다. */
export function nearest(meta: Meta, lat: number, lng: number, tiles: (Tile | null)[], far: FarCell | null): BrandResult[] {
  const nb = meta.brands.length;
  const best: (Store | null)[] = new Array(nb).fill(null);
  const bestKm: number[] = new Array(nb).fill(Infinity);
  const within: Record<Tier, number>[] = Array.from({ length: nb }, () => ({ 3: 0, 10: 0, 30: 0 }));
  for (const t of tiles) {
    if (!t) continue;
    for (let i = 0; i < t.b.length; i++) {
      const b = t.b[i];
      const km = haversineKm(lat, lng, t.la[i], t.ln[i]);
      const w = walkMinutes(km);
      for (const tr of TIERS) if (w <= tr) within[b][tr]++;
      if (km < bestKm[b]) {
        bestKm[b] = km;
        best[b] = { name: t.n[i], addr: t.a[i], lat: t.la[i], lng: t.ln[i], suspect: t.s[i] === 1 };
      }
    }
  }
  const r = meta.tile.r_km;
  if (far) {
    for (let b = 0; b < nb; b++) {
      if (bestKm[b] <= r) continue;
      for (const c of far[String(b)] ?? []) {
        const km = haversineKm(lat, lng, c[0], c[1]);
        if (km < bestKm[b]) {
          bestKm[b] = km;
          best[b] = { name: c[2], addr: c[3], lat: c[0], lng: c[1], suspect: c[4] === 1 };
        }
      }
    }
  }
  return meta.brands.map((_, b) => {
    const km = bestKm[b];
    const walkMin = Number.isFinite(km) ? walkMinutes(km) : Infinity;
    return { brand: b, store: best[b], km, walkMin, tier: tierOf(walkMin), within: within[b] };
  });
}

/** 결과 요약: 세권(10분 이내) 브랜드, 초세권(3분), 배달 추정권(30분) */
export interface Summary {
  segwon: BrandResult[]; // 10분 이내
  cho: BrandResult[]; // 3분 이내
  delivery: BrandResult[]; // 10분 초과 30분 이내
  groups: string[]; // 묶음 세권(편세권 등)
}

const GROUPS: { label: string; category: string; tier: Tier }[] = [
  { label: "편세권", category: "conv", tier: 3 },
  { label: "커세권", category: "cafe", tier: 3 },
  { label: "버세권", category: "burger", tier: 10 },
  { label: "치세권", category: "chicken", tier: 10 },
  { label: "빵세권", category: "bakery", tier: 10 },
  { label: "슈세권", category: "super", tier: 10 },
  { label: "몰세권", category: "mart", tier: 10 },
  { label: "영세권", category: "cinema", tier: 10 },
];

export function summarize(meta: Meta, rs: BrandResult[]): Summary {
  const byMin = (a: BrandResult, b: BrandResult) => a.walkMin - b.walkMin;
  const segwon = rs.filter((r) => r.tier === 3 || r.tier === 10).sort(byMin);
  const cho = rs.filter((r) => r.tier === 3).sort(byMin);
  const delivery = rs.filter((r) => r.tier === 30).sort(byMin);
  const groups = GROUPS.filter((g) =>
    rs.some((r) => meta.brands[r.brand].category === g.category && r.tier !== null && r.tier <= g.tier),
  ).map((g) => g.label);
  return { segwon, cho, delivery, groups };
}

export function fmtDistance(km: number): string {
  if (!Number.isFinite(km)) return "-";
  if (km < 1) return `${Math.round(km * 1000)}m`;
  if (km < 10) return `${km.toFixed(1)}km`;
  return `${Math.round(km)}km`;
}

export function fmtWalk(min: number): string {
  if (!Number.isFinite(min)) return "-";
  if (min <= 1) return "1분 이내";
  // 올림: 화면의 "N분"이 단계(3·10·30분)와 어긋나지 않게 한다(10.003분은 "11분", 30분 단계)
  const m = Math.ceil(min);
  if (m < 60) return `${m}분`;
  const h = Math.floor(m / 60);
  return h >= 10 ? `${h}시간+` : `${h}시간 ${m % 60}분`;
}

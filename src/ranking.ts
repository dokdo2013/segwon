// 정적 랭킹 데이터(육각형 스팟 · 최신 행정동 · 시군구) 로더 및 오프라인 좌표→행정동 판정.
import type { Fetcher } from "./data";
import { latlngToHex } from "./hex";

export interface SpotRank {
  rank: number;
  delta: number | null;
  q: number;
  r: number;
  lat: number;
  lng: number;
  hex_lat: number;
  hex_lng: number;
  segwon: number;
  cho: number;
  stores: number;
  adm_cd: string;
  adm_nm: string;
  sido: string;
  sgg: string;
  dong: string;
  hint: string;
}

export interface DongRank {
  i: number;
  cd: string;
  nm: string;
  sido: string;
  sgg: string;
  dong: string;
  rank: number;
  med_rank: number;
  sido_rank: number;
  sido_total: number;
  sgg_rank: number;
  sgg_total: number;
  delta: number | null;
  peak: number;
  cho: number;
  med: number;
  stores: number;
  lat: number;
  lng: number;
}

export interface SggRank {
  rank: number;
  delta: number | null;
  sido: string;
  sgg: string;
  peak: number;
  cho: number;
  med: number;
  dongs: number;
  stores: number;
  top_dong: string;
  lat: number;
  lng: number;
}

export interface SidoMeta {
  sido: string;
  dongs: number;
  peak: number;
  top_dong: string;
}

export interface RankSummary {
  date: string;
  adm_version: string;
  adm_source: string;
  brand_count: number;
  store_count: number;
  hex: {
    radius_km: number;
    spacing_km: number;
    area_km2: number;
    proj_lat: number;
    total_active: number;
    dist: number[];
  };
  dong_total: number;
  dong_dist: number[];
  sgg_total: number;
  cell: { lat: number; lng: number };
  adm_cells: string[];
  sidos: SidoMeta[];
  spots: SpotRank[];
  sgg: SggRank[];
}

/** [admIdx, [minLng, minLat, maxLng, maxLat], polygons([[[lng, lat], ...], ...])] */
export type AdmCellEntry = [number, [number, number, number, number], [number, number][][][]];

export interface LocationRankInfo {
  /** 1세권 이상 전국 육각형 생활권 기준 상위 % (0.1~100, 0세권이면 null) */
  spotTopPct: number | null;
  spotTotal: number;
  /** 최신 행정동 매칭 결과 */
  dong: DongRank | null;
  dongTotal: number;
  dongTopPct: number | null;
  /** 소속 육각형 axial 좌표 */
  hex: [number, number];
  dataDate: string;
  admVersion: string;
}

/** 히스토그램 dist(인덱스 = 세권 수)에서 해당 score가 상위 몇 %인지 계산한다. */
export function topPercentFromDist(score: number, dist: number[], total: number): number | null {
  if (total <= 0 || score <= 0) return null;
  let higher = 0;
  for (let i = Math.floor(score) + 1; i < dist.length; i++) {
    higher += dist[i] ?? 0;
  }
  const pct = ((higher + 1) / total) * 100;
  return Math.max(0.1, Math.min(100, Math.round(pct * 10) / 10));
}

export function topPercentFromRank(rank: number, total: number): number | null {
  if (total <= 0 || rank <= 0) return null;
  const pct = (rank / total) * 100;
  return Math.max(0.1, Math.min(100, Math.round(pct * 10) / 10));
}

export function fmtTopPercent(pct: number | null): string {
  if (pct === null) return "권역 외";
  if (pct <= 0.1) return "상위 0.1%";
  return pct < 10 ? `상위 ${pct.toFixed(1)}%` : `상위 ${Math.round(pct)}%`;
}

export function fmtRankDelta(delta: number | null): string | null {
  if (delta === null || delta === 0) return null;
  return delta > 0 ? `▲${delta}` : `▼${Math.abs(delta)}`;
}

function pointInRing(px: number, py: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    if ((yi > py) !== (yj > py)) {
      const xint = xi + ((py - yi) * (xj - xi)) / (yj - yi);
      if (px < xint) inside = !inside;
    }
  }
  return inside;
}

/** 큰 격자 내 행정동 경계 목록에서 (lat, lng)가 속한 행정동 인덱스(adm_i)를 찾는다. */
export function findAdmIndex(lat: number, lng: number, entries: AdmCellEntry[] | null): number | null {
  if (!entries || entries.length === 0) return null;
  for (const [admIdx, bbox, polys] of entries) {
    if (lng < bbox[0] || lng > bbox[2] || lat < bbox[1] || lat > bbox[3]) continue;
    for (const rings of polys) {
      if (!rings.length || !pointInRing(lng, lat, rings[0])) continue;
      let inHole = false;
      for (let h = 1; h < rings.length; h++) {
        if (pointInRing(lng, lat, rings[h])) {
          inHole = true;
          break;
        }
      }
      if (!inHole) return admIdx;
    }
  }
  return null;
}

/** 시도 이름을 2~3글자 짧은 라벨로 줄인다(필터 칩용). */
export function shortSido(sido: string): string {
  const map: Record<string, string> = {
    서울특별시: "서울",
    부산광역시: "부산",
    대구광역시: "대구",
    인천광역시: "인천",
    대전광역시: "대전",
    울산광역시: "울산",
    세종특별자치시: "세종",
    경기도: "경기",
    강원특별자치도: "강원",
    충청북도: "충북",
    충청남도: "충남",
    전북특별자치도: "전북",
    전남광주통합특별시: "전남·광주",
    경상북도: "경북",
    경상남도: "경남",
    제주특별자치도: "제주",
  };
  return map[sido] ?? sido;
}

export class RankingStore {
  private summaryPromise: Promise<RankSummary | null> | null = null;
  private dongsPromise: Promise<DongRank[] | null> | null = null;
  private admCells = new Map<string, Promise<AdmCellEntry[] | null>>();
  private admCellSet: Set<string> | null = null;

  constructor(private fetcher: Fetcher) {}

  private fetchJson<T>(path: string): Promise<T | null> {
    return this.fetcher(path)
      .then(async (r) => (r.ok ? ((await r.json()) as T) : null))
      .catch(() => null);
  }

  summary(): Promise<RankSummary | null> {
    if (!this.summaryPromise) {
      this.summaryPromise = this.fetchJson<RankSummary>("/data/rank/summary.json").then((s) => {
        if (s) this.admCellSet = new Set(s.adm_cells);
        else this.summaryPromise = null;
        return s;
      });
    }
    return this.summaryPromise;
  }

  dongs(): Promise<DongRank[] | null> {
    if (!this.dongsPromise) {
      this.dongsPromise = this.fetchJson<DongRank[]>("/data/rank/dongs.json").then((d) => {
        if (!d) this.dongsPromise = null;
        return d;
      });
    }
    return this.dongsPromise;
  }

  private admCell(key: string): Promise<AdmCellEntry[] | null> {
    if (this.admCellSet && !this.admCellSet.has(key)) return Promise.resolve(null);
    let p = this.admCells.get(key);
    if (!p) {
      p = this.fetchJson<AdmCellEntry[]>(`/data/adm/${key}.json`);
      this.admCells.set(key, p);
    }
    return p;
  }

  /** 임의 좌표와 세권 수로 전국 상위 % + 소속 행정동 순위를 오프라인 정적 파일로 즉시 조회한다. */
  async lookupLocation(lat: number, lng: number, segwonCount: number): Promise<LocationRankInfo | null> {
    const sum = await this.summary();
    if (!sum) return null;
    const cy = Math.floor(lat / sum.cell.lat);
    const cx = Math.floor(lng / sum.cell.lng);
    const key = `${cy}_${cx}`;
    const [entries, dongs] = await Promise.all([this.admCell(key), this.dongs()]);
    const admIdx = findAdmIndex(lat, lng, entries);
    const dong = admIdx !== null && dongs ? (dongs[admIdx] ?? null) : null;
    const spotTopPct = topPercentFromDist(segwonCount, sum.hex.dist, sum.hex.total_active);
    const dongTopPct = dong ? topPercentFromRank(dong.rank, sum.dong_total) : null;
    return {
      spotTopPct,
      spotTotal: sum.hex.total_active,
      dong,
      dongTotal: sum.dong_total,
      dongTopPct,
      hex: latlngToHex(lat, lng, sum.hex.radius_km),
      dataDate: sum.date,
      admVersion: sum.adm_version,
    };
  }
}

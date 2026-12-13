import type { Tone } from "@dokdo2013/hana-ui-react";
import type { BrandResult, Tier } from "./geo";
import type { LocationRankInfo } from "./ranking";

export const CATEGORY_LABELS: Record<string, string> = {
  conv: "편의점",
  cafe: "카페",
  burger: "버거",
  pizza: "피자",
  chicken: "치킨",
  bakery: "빵·디저트",
  food: "식사",
  retail: "생활·쇼핑",
  mart: "대형마트",
  super: "슈퍼마켓",
  cinema: "영화관",
};

export const CATEGORY_ORDER = Object.keys(CATEGORY_LABELS);

/** 묶음 세권 이름 → 업종 코드(클릭 시 해당 업종 필터로 연동) */
export const BUNDLE_TO_CATEGORY: Record<string, string> = {
  편세권: "conv",
  커세권: "cafe",
  버세권: "burger",
  치세권: "chicken",
  빵세권: "bakery",
  슈세권: "super",
  몰세권: "mart",
  영세권: "cinema",
};

export interface TierSectionMeta {
  tier: Tier | null;
  label: string;
  timeLabel: string;
  tone: Tone;
  variant: "subtle" | "outline";
}

export const TIER_SECTIONS: TierSectionMeta[] = [
  { tier: 3, label: "초세권", timeLabel: "3분", tone: "success", variant: "subtle" },
  { tier: 10, label: "세권", timeLabel: "10분", tone: "accent", variant: "subtle" },
  { tier: 30, label: "배달 추정권", timeLabel: "30분", tone: "warning", variant: "subtle" },
  { tier: null, label: "권역 외", timeLabel: "30분 초과", tone: "neutral", variant: "outline" },
];

export function naverMapLink(r: BrandResult): string {
  if (!r.store) return "";
  const c = `${r.store.lng.toFixed(7)},${r.store.lat.toFixed(7)},17,0,0,0,dh`;
  return `https://map.naver.com/p/search/${encodeURIComponent(r.store.name)}?c=${c}`;
}

export function storeCountLabel(r: BrandResult): string {
  if (r.tier === 3 || r.tier === 10) return `10분 내 ${r.within[10]}곳`;
  if (r.tier === 30) return "배달 추정";
  return "권역 외";
}

export interface Pin {
  lat: number;
  lng: number;
  title: string;
  results?: BrandResult[];
  /** 전국 생활권 상위 % 및 최신 행정동 순위 */
  rankInfo?: LocationRankInfo | null;
  /** 스팟 랭킹에서 진입했을 때 지도에 표시할 육각형 axial 좌표 */
  spotHex?: [number, number] | null;
  /** 기기 위치(내 위치)로 고른 핀: 주소창·서버로 좌표를 보내지 않는다 */
  mine?: boolean;
}

export interface SearchHit {
  name: string;
  addr: string;
  lat: number;
  lng: number;
  cat?: string;
}

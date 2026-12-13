// 지도 화면을 감싼다. 기본은 네이버 지도(NCP Maps JS v3), 키가 없거나 인증·로딩이 실패하면 OSM(MapLibre)으로 바꾼다.

export type PinId = "a" | "b";

export interface Ring {
  lat: number;
  lng: number;
  km: number;
  color: string;
  fillOpacity: number;
  dash: boolean;
}

export interface StoreDot {
  lat: number;
  lng: number;
  color: string;
  label: string;
  name: string;
  info: string;
}

export interface HexOverlay {
  vertices: [number, number][];
  color: string;
  fillOpacity: number;
}

export interface MapView {
  kind: "naver" | "osm";
  onClick(cb: (lat: number, lng: number) => void): void;
  setPin(id: PinId, lat: number, lng: number, onDragEnd: (lat: number, lng: number) => void): void;
  removePin(id: PinId): void;
  setOverlays(rings: Ring[], dots: StoreDot[], hexes?: HexOverlay[]): void;
  /** offsetY>0이면 그 픽셀만큼 위(보이는 칸 가운데)에 오도록 맞춘다. */
  flyTo(lat: number, lng: number, minZoom: number, offsetY?: number): void;
  fitBounds(a: [number, number], b: [number, number]): void;
  zoomBy(delta: number): void;
}

export const DEFAULT_CENTER: [number, number] = [37.5665, 126.978];

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function readCssToken(name: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

/** 위치 핀(Hana UI 시맨틱 토큰 색 사용). A는 기본 텍스트/액센트, B는 바이올렛. */
export function pinHtml(id: PinId): string {
  const fill = readCssToken("--color-surface", "currentColor");
  const stroke = readCssToken(id === "a" ? "--color-text-primary" : "--color-violet", "currentColor");
  const dot = readCssToken(id === "a" ? "--color-accent" : "--color-violet", "currentColor");
  return `<div class="sg-pin sg-pin-${id}"><svg viewBox="-1 -1 40 46" aria-label="${id.toUpperCase()} 위치"><path d="M19 0 C8 0 0 8 0 18 C0 30 19 44 19 44 C19 44 38 30 38 18 C38 8 30 0 19 0 Z" fill="${fill}" stroke="${stroke}" stroke-width="2"/><circle cx="19" cy="18" r="6" fill="${dot}"/></svg></div>`;
}

/** 네이버 지도 Client ID: 빌드 때 VITE_NCP_MAP_KEY_ID. 공개 키(서비스 URL로 제한된다). */
export function naverKeyId(): string {
  return (import.meta.env.VITE_NCP_MAP_KEY_ID as string | undefined)?.trim() || "";
}

export async function createMap(container: string): Promise<MapView> {
  const force = new URLSearchParams(location.search).get("map");
  const key = naverKeyId();
  if (key && force !== "osm") {
    try {
      const { createNaverMap } = await import("./map-naver");
      const m = await createNaverMap(container, key);
      document.body.dataset.map = "naver";
      return m;
    } catch (e) {
      console.warn("네이버 지도를 쓰지 못해 OSM 지도로 바꿉니다:", e);
      const el = document.getElementById(container);
      if (el) el.innerHTML = "";
    }
  }
  const { createOsmMap } = await import("./map-osm");
  const m = await createOsmMap(container);
  document.body.dataset.map = "osm";
  return m;
}

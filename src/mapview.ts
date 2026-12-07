// 지도 화면을 감싼다. 기본은 네이버 지도(NCP Maps JS v3), 키가 없거나 인증·로딩이 실패하면 OSM(MapLibre)으로 바꾼다.

export type PinId = "a" | "b";

export interface Ring {
  lat: number;
  lng: number;
  km: number;
  color: string;
}

export interface StoreDot {
  lat: number;
  lng: number;
  color: string;
  label: string;
  name: string;
  info: string;
}

export interface MapView {
  kind: "naver" | "osm";
  onClick(cb: (lat: number, lng: number) => void): void;
  setPin(id: PinId, lat: number, lng: number, onDragEnd: (lat: number, lng: number) => void): void;
  removePin(id: PinId): void;
  setOverlays(rings: Ring[], dots: StoreDot[]): void;
  flyTo(lat: number, lng: number, minZoom: number): void;
  fitBounds(a: [number, number], b: [number, number]): void;
}

export const DEFAULT_CENTER: [number, number] = [37.5665, 126.978];

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function pinHtml(id: PinId): string {
  return `<div class="pin pin-${id}"><span>${id.toUpperCase()}</span></div>`;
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
      document.getElementById(container)!.innerHTML = "";
    }
  }
  const { createOsmMap } = await import("./map-osm");
  const m = await createOsmMap(container);
  document.body.dataset.map = "osm";
  return m;
}

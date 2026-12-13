// 네이버 지도(NCP Maps JavaScript API v3) 구현.
import { DEFAULT_CENTER, esc, pinHtml, type HexOverlay, type MapView, type PinId, type Ring, type StoreDot } from "./mapview";

declare global {
  interface Window {
    naver?: any;
    navermap_authFailure?: () => void;
  }
}

const SDK = "https://oapi.map.naver.com/openapi/v3/maps.js";

function loadSdk(key: string, timeoutMs = 10000): Promise<any> {
  return new Promise((resolve, reject) => {
    if (window.naver?.maps) return resolve(window.naver);
    const timer = setTimeout(() => reject(new Error("네이버 지도 로딩 시간 초과")), timeoutMs);
    window.navermap_authFailure = () => {
      clearTimeout(timer);
      reject(new Error("네이버 지도 인증 실패(Client ID·서비스 URL 확인)"));
    };
    const s = document.createElement("script");
    s.src = `${SDK}?ncpKeyId=${encodeURIComponent(key)}`;
    s.async = true;
    s.onload = () => {
      clearTimeout(timer);
      if (window.naver?.maps) resolve(window.naver);
      else reject(new Error("네이버 지도 SDK가 비어 있음"));
    };
    s.onerror = () => {
      clearTimeout(timer);
      reject(new Error("네이버 지도 SDK를 불러오지 못함"));
    };
    document.head.appendChild(s);
  });
}

export async function createNaverMap(container: string, key: string): Promise<MapView> {
  const naver = await loadSdk(key);
  const N = naver.maps;
  let authFailed = false;
  const map = new N.Map(container, {
    center: new N.LatLng(DEFAULT_CENTER[0], DEFAULT_CENTER[1]),
    zoom: 13,
    zoomControl: false,
    scaleControl: false,
    mapDataControl: false,
    logoControlOptions: { position: N.Position.BOTTOM_LEFT },
  });
  // 인증 실패는 지도를 만든 뒤에 비동기로 올 수 있다. 짧게 기다려 확인한다.
  window.navermap_authFailure = () => {
    authFailed = true;
  };
  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (!done) {
        done = true;
        resolve();
      }
    };
    N.Event.once(map, "init", finish);
    setTimeout(finish, 1500);
  });
  if (authFailed) {
    map.destroy?.();
    throw new Error("네이버 지도 인증 실패(Client ID·서비스 URL 확인)");
  }

  // 처음 화면에서 결과 화면으로 바뀌면 지도 칸 높이가 달라진다. 중심을 지키며 크기를 맞춘다.
  const el = document.getElementById(container)!;
  new ResizeObserver(() => {
    const c = map.getCenter();
    map.setSize(new N.Size(el.clientWidth, el.clientHeight));
    map.setCenter(c);
  }).observe(el);

  const pinMarkers: Partial<Record<PinId, any>> = {};
  let rings: any[] = [];
  let hexes: any[] = [];
  let dots: any[] = [];
  const info = new N.InfoWindow({ content: "", borderWidth: 0, backgroundColor: "transparent", disableAnchor: true, pixelOffset: new N.Point(0, -8) });
  let overlayClickAt = 0;

  return {
    kind: "naver",
    onClick(cb) {
      N.Event.addListener(map, "click", (e: any) => {
        if (Date.now() - overlayClickAt < 300) return; // 점·핀을 누른 클릭이 지도로 새는 것을 막는다
        info.close();
        cb(e.coord.lat(), e.coord.lng());
      });
    },
    setPin(id, lat, lng, onDragEnd) {
      pinMarkers[id]?.setMap(null);
      const m = new N.Marker({
        map,
        position: new N.LatLng(lat, lng),
        draggable: true,
        zIndex: 200,
        icon: { content: pinHtml(id), anchor: new N.Point(19, 44) },
      });
      N.Event.addListener(m, "click", () => (overlayClickAt = Date.now()));
      N.Event.addListener(m, "dragend", () => {
        overlayClickAt = Date.now();
        const p = m.getPosition();
        onDragEnd(p.lat(), p.lng());
      });
      pinMarkers[id] = m;
    },
    removePin(id) {
      pinMarkers[id]?.setMap(null);
      delete pinMarkers[id];
    },
    setOverlays(rs: Ring[], ds: StoreDot[], hs: HexOverlay[] = []) {
      for (const o of [...rings, ...hexes, ...dots]) o.setMap(null);
      info.close();
      hexes = hs.map(
        (h) =>
          new N.Polygon({
            map,
            paths: [h.vertices.map(([lat, lng]) => new N.LatLng(lat, lng))],
            strokeColor: h.color,
            strokeOpacity: 0.9,
            strokeWeight: 2,
            fillColor: h.color,
            fillOpacity: h.fillOpacity,
            clickable: false,
          }),
      );
      rings = rs.map(
        (r) =>
          new N.Circle({
            map,
            center: new N.LatLng(r.lat, r.lng),
            radius: r.km * 1000,
            strokeColor: r.color,
            strokeOpacity: 1,
            strokeWeight: 1.5,
            strokeStyle: r.dash ? "shortdash" : "solid",
            fillColor: r.color,
            fillOpacity: r.fillOpacity,
            clickable: false,
          }),
      );
      dots = ds.map((d) => {
        const m = new N.Marker({
          map,
          position: new N.LatLng(d.lat, d.lng),
          zIndex: 100,
          icon: {
            content: `<div class="sdot" style="--c:${d.color}" title="${esc(d.label)}"><i></i></div>`,
            anchor: new N.Point(6, 6),
          },
        });
        N.Event.addListener(m, "click", () => {
          overlayClickAt = Date.now();
          info.setContent(`<div class="iw"><b>${esc(d.name)}</b><br>${esc(d.info)}</div>`);
          info.open(map, m);
        });
        return m;
      });
    },
    flyTo(lat, lng, minZoom, offsetY = 0) {
      const z = Math.max(map.getZoom(), minZoom);
      // 시트가 가린 만큼 중심을 아래로 내려 핀이 보이는 영역 가운데 오게 한다(panBy는 이동 중 재귀 오류가 나서 쓰지 않음)
      const dLat = offsetY ? (offsetY * 360 * Math.cos((lat * Math.PI) / 180)) / (256 * 2 ** z) : 0;
      map.morph(new N.LatLng(lat - dLat, lng), z);
    },
    zoomBy(delta) {
      map.setZoom(map.getZoom() + delta, true);
    },
    fitBounds(a, b) {
      const bounds = new N.LatLngBounds(
        new N.LatLng(Math.min(a[0], b[0]), Math.min(a[1], b[1])),
        new N.LatLng(Math.max(a[0], b[0]), Math.max(a[1], b[1])),
      );
      map.fitBounds(bounds, { top: 80, right: 80, bottom: 80, left: 80 });
    },
  };
}

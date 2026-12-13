// OSM(OpenFreeMap + MapLibre) 대체 지도. 네이버 지도를 쓸 수 없을 때만 불러온다.
import maplibregl, { type GeoJSONSource } from "maplibre-gl";
import type { Feature, FeatureCollection } from "geojson";
import "maplibre-gl/dist/maplibre-gl.css";
import { DEFAULT_CENTER, esc, pinHtml, readCssToken, type HexOverlay, type MapView, type PinId, type Ring, type StoreDot } from "./mapview";

const emptyFc = (): FeatureCollection => ({ type: "FeatureCollection", features: [] });

function circle(r: Ring): Feature {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 64; i++) {
    const t = (i / 64) * 2 * Math.PI;
    pts.push([r.lng + (r.km / (111.32 * Math.cos((r.lat * Math.PI) / 180))) * Math.cos(t), r.lat + (r.km / 111.32) * Math.sin(t)]);
  }
  return { type: "Feature", properties: { color: r.color, fop: r.fillOpacity, dash: r.dash ? 1 : 0 }, geometry: { type: "Polygon", coordinates: [pts] } };
}

function hexFeature(h: HexOverlay): Feature {
  const pts: [number, number][] = h.vertices.map(([lat, lng]) => [lng, lat]);
  if (pts.length > 0) pts.push(pts[0]);
  return {
    type: "Feature",
    properties: { color: h.color, fop: h.fillOpacity },
    geometry: { type: "Polygon", coordinates: [pts] },
  };
}

export async function createOsmMap(container: string): Promise<MapView> {
  const map = new maplibregl.Map({
    container,
    style: "https://tiles.openfreemap.org/styles/liberty",
    center: [DEFAULT_CENTER[1], DEFAULT_CENTER[0]],
    zoom: 12,
    attributionControl: { compact: true },
  });
  await new Promise<void>((resolve) => map.once("load", () => resolve()));
  for (const layer of map.getStyle().layers ?? []) {
    if (layer.type === "symbol" && (layer.layout as any)?.["text-field"]) {
      map.setLayoutProperty(layer.id, "text-field", ["coalesce", ["get", "name:ko"], ["get", "name"]]);
    }
  }
  map.addSource("hexes", { type: "geojson", data: emptyFc() });
  map.addSource("rings", { type: "geojson", data: emptyFc() });
  map.addSource("stores", { type: "geojson", data: emptyFc() });
  map.addLayer({ id: "hexes-fill", type: "fill", source: "hexes", paint: { "fill-color": ["get", "color"], "fill-opacity": ["get", "fop"] } });
  map.addLayer({ id: "hexes-line", type: "line", source: "hexes", paint: { "line-color": ["get", "color"], "line-width": 2 } });
  map.addLayer({ id: "rings-fill", type: "fill", source: "rings", paint: { "fill-color": ["get", "color"], "fill-opacity": ["get", "fop"] } });
  map.addLayer({
    id: "rings-line",
    type: "line",
    source: "rings",
    filter: ["==", ["get", "dash"], 1],
    paint: { "line-color": ["get", "color"], "line-width": 1.5, "line-dasharray": [2.7, 2] },
  });
  map.addLayer({
    id: "rings-solid",
    type: "line",
    source: "rings",
    filter: ["==", ["get", "dash"], 0],
    paint: { "line-color": ["get", "color"], "line-width": 1.5 },
  });
  map.addLayer({
    id: "stores-dot",
    type: "circle",
    source: "stores",
    paint: {
      "circle-radius": 4.5,
      "circle-color": ["get", "color"],
      "circle-stroke-color": readCssToken("--color-surface", "currentColor"),
      "circle-stroke-width": 1.5,
    },
  });
  map.on("click", "stores-dot", (e) => {
    const f = e.features?.[0];
    if (!f) return;
    new maplibregl.Popup({ offset: 10 })
      .setLngLat((f.geometry as any).coordinates)
      .setHTML(`<div class="iw"><b>${esc(String(f.properties.name))}</b><br>${esc(String(f.properties.info))}</div>`)
      .addTo(map);
  });

  new ResizeObserver(() => map.resize()).observe(map.getContainer());
  const markers: Partial<Record<PinId, maplibregl.Marker>> = {};
  return {
    kind: "osm",
    onClick(cb) {
      map.on("click", (e) => {
        if (map.queryRenderedFeatures(e.point, { layers: ["stores-dot"] }).length) return;
        cb(e.lngLat.lat, e.lngLat.lng);
      });
    },
    setPin(id, lat, lng, onDragEnd) {
      markers[id]?.remove();
      const wrap = document.createElement("div");
      wrap.innerHTML = pinHtml(id);
      const el = wrap.firstElementChild as HTMLElement;
      const m = new maplibregl.Marker({ element: el, draggable: true, anchor: "bottom" }).setLngLat([lng, lat]).addTo(map);
      m.on("dragend", () => {
        const p = m.getLngLat();
        onDragEnd(p.lat, p.lng);
      });
      markers[id] = m;
    },
    removePin(id) {
      markers[id]?.remove();
      delete markers[id];
    },
    setOverlays(rs: Ring[], ds: StoreDot[], hs: HexOverlay[] = []) {
      (map.getSource("hexes") as GeoJSONSource).setData({ type: "FeatureCollection", features: hs.map(hexFeature) });
      (map.getSource("rings") as GeoJSONSource).setData({ type: "FeatureCollection", features: rs.map(circle) });
      (map.getSource("stores") as GeoJSONSource).setData({
        type: "FeatureCollection",
        features: ds.map((d) => ({
          type: "Feature",
          properties: { name: d.name, label: d.label, info: d.info, color: d.color },
          geometry: { type: "Point", coordinates: [d.lng, d.lat] },
        })),
      });
    },
    flyTo(lat, lng, minZoom, offsetY = 0) {
      map.flyTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), minZoom), offset: [0, -offsetY] });
    },
    zoomBy(delta) {
      map.zoomTo(map.getZoom() + delta);
    },
    fitBounds(a, b) {
      map.fitBounds(
        [
          [Math.min(a[1], b[1]), Math.min(a[0], b[0])],
          [Math.max(a[1], b[1]), Math.max(a[0], b[0])],
        ],
        { padding: 80, maxZoom: 15 },
      );
    },
  };
}

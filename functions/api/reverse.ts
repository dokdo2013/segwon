// 좌표 → 사람이 읽는 주소(OSM Nominatim). 실패하면 빈 값.
export const onRequestGet: PagesFunction = async ({ request }) => {
  const sp = new URL(request.url).searchParams;
  const lat = Number(sp.get("lat"));
  const lng = Number(sp.get("lng"));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return Response.json({ error: "lat,lng 필요" }, { status: 400 });
  const u = new URL("https://nominatim.openstreetmap.org/reverse");
  u.search = new URLSearchParams({
    lat: lat.toFixed(5),
    lon: lng.toFixed(5),
    format: "jsonv2",
    zoom: "17",
    "accept-language": "ko",
  }).toString();
  try {
    const r = await fetch(u, { headers: { "User-Agent": "segwon.kr (+https://github.com/dokdo2013/segwon)" } });
    if (!r.ok) return Response.json({});
    const d = (await r.json()) as { address?: Record<string, string>; name?: string };
    const a = d.address ?? {};
    const area = [a.city || a.county || a.province, a.borough || a.city_district || a.town, a.suburb || a.quarter || a.village]
      .filter(Boolean)
      .join(" ");
    const name = [area, d.name || a.road].filter(Boolean).join(" ");
    return Response.json({ name: name || undefined }, { headers: { "Cache-Control": "public, max-age=86400" } });
  } catch {
    return Response.json({});
  }
};

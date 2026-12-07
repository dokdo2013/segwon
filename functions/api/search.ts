// 주소·장소 검색. 카카오맵 웹 검색을 먼저 쓰고, 안 되면 OSM Nominatim으로 찾는다.
interface Hit {
  name: string;
  addr: string;
  lat: number;
  lng: number;
  cat?: string;
}

const UA = "segwon.kr (+https://github.com/dokdo2013/segwon)";

function kakaoAddr(a: string | undefined): string {
  if (!a) return "";
  if (!a.includes("|")) return a;
  const [sido, sgg, x, road, main, sub] = a.split("|");
  return [sido, sgg, x, road, main + (sub && sub !== "0" ? `-${sub}` : "")].filter(Boolean).join(" ");
}

async function kakao(q: string): Promise<Hit[]> {
  const u = new URL("https://search.map.kakao.com/mapsearch/map.daum");
  u.search = new URLSearchParams({ q, msFlag: "A", page: "1", sort: "0" }).toString();
  const r = await fetch(u, { headers: { Referer: "https://map.kakao.com/", "User-Agent": `Mozilla/5.0 ${UA}` } });
  if (!r.ok) throw new Error(`kakao ${r.status}`);
  const d = (await r.json()) as { address?: any[]; place?: any[] };
  const out: Hit[] = [];
  for (const a of d.address ?? []) out.push({ name: a.addr, addr: "주소", lat: +a.lat, lng: +a.lon });
  for (const p of d.place ?? [])
    out.push({
      name: p.name,
      addr: kakaoAddr(p.new_address_disp || p.new_address) || p.address || "",
      lat: +p.lat,
      lng: +p.lon,
      cat: p.last_cate_name || undefined,
    });
  return out.filter((h) => Number.isFinite(h.lat) && Number.isFinite(h.lng)).slice(0, 10);
}

async function nominatim(q: string): Promise<Hit[]> {
  const u = new URL("https://nominatim.openstreetmap.org/search");
  u.search = new URLSearchParams({ q, format: "jsonv2", countrycodes: "kr", limit: "8", "accept-language": "ko" }).toString();
  const r = await fetch(u, { headers: { "User-Agent": UA } });
  if (!r.ok) return [];
  const d = (await r.json()) as any[];
  return d.map((x) => ({ name: x.name || x.display_name.split(",")[0], addr: x.display_name, lat: +x.lat, lng: +x.lon }));
}

export const onRequestGet: PagesFunction = async ({ request }) => {
  const q = (new URL(request.url).searchParams.get("q") || "").trim().slice(0, 80);
  if (!q) return Response.json({ items: [] });
  let items: Hit[] = [];
  let source = "kakao";
  try {
    items = await kakao(q);
  } catch {
    items = [];
  }
  if (!items.length) {
    source = "osm";
    items = await nominatim(q).catch(() => []);
  }
  return Response.json({ items, source }, { headers: { "Cache-Control": "public, max-age=3600" } });
};

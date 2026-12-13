// GET /api/segwon?lat=..&lng=..  브랜드별 최근접 지점과 세권 판정(JSON). 화면과 같은 계산 코드를 쓴다.
import { SegwonData } from "../../src/data";
import { summarize } from "../../src/geo";
import { RankingStore } from "../../src/ranking";

interface Env {
  ASSETS: Fetcher;
}

let cached: { data: SegwonData; rank: RankingStore; at: number } | null = null;

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const t0 = Date.now();
  const sp = new URL(request.url).searchParams;
  const lat = Number(sp.get("lat"));
  const lng = Number(sp.get("lng"));
  if (!Number.isFinite(lat) || !Number.isFinite(lng))
    return Response.json({ error: "lat, lng 숫자가 필요합니다" }, { status: 400 });
  const origin = new URL(request.url).origin;
  if (!cached || Date.now() - cached.at > 10 * 60 * 1000) {
    const fetcher = (p: string) => env.ASSETS.fetch(new URL(p, origin));
    const data = await SegwonData.load(fetcher);
    cached = { data, rank: new RankingStore(fetcher), at: Date.now() };
  }
  const { data, rank } = cached;
  let rs;
  try {
    rs = await data.query(lat, lng);
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 422 });
  }
  const m = data.meta;
  const sm = summarize(m, rs);
  const rankInfo = await rank.lookupLocation(lat, lng, sm.segwon.length).catch(() => null);
  const brands = rs.map((r) => ({
    id: m.brands[r.brand].id,
    name: m.brands[r.brand].name,
    label: m.brands[r.brand].label,
    category: m.brands[r.brand].category,
    tier: r.tier,
    distance_m: Number.isFinite(r.km) ? Math.round(r.km * 1000) : null,
    walk_min: Number.isFinite(r.walkMin) ? Math.ceil(r.walkMin * 10) / 10 : null,
    within: r.within,
    store: r.store && {
      name: r.store.name,
      address: r.store.addr,
      lat: r.store.lat,
      lng: r.store.lng,
      suspect: r.store.suspect,
    },
  }));
  return Response.json(
    {
      lat,
      lng,
      data_date: m.date,
      segwon: sm.segwon.map((r) => m.brands[r.brand].label),
      cho: sm.cho.map((r) => m.brands[r.brand].label),
      delivery: sm.delivery.map((r) => m.brands[r.brand].label),
      groups: sm.groups,
      ranking: rankInfo
        ? {
            spot_top_pct: rankInfo.spotTopPct,
            spot_total: rankInfo.spotTotal,
            hex: rankInfo.hex,
            adm_version: rankInfo.admVersion,
            dong: rankInfo.dong
              ? {
                  cd: rankInfo.dong.cd,
                  nm: rankInfo.dong.nm,
                  rank: rankInfo.dong.rank,
                  total: rankInfo.dongTotal,
                  top_pct: rankInfo.dongTopPct,
                  sido_rank: rankInfo.dong.sido_rank,
                  sido_total: rankInfo.dong.sido_total,
                  sgg_rank: rankInfo.dong.sgg_rank,
                  sgg_total: rankInfo.dong.sgg_total,
                  peak: rankInfo.dong.peak,
                  med: rankInfo.dong.med,
                }
              : null,
          }
        : null,
      brands,
      took_ms: Date.now() - t0,
    },
    { headers: { "Cache-Control": "public, max-age=600", "Access-Control-Allow-Origin": "*" } },
  );
};

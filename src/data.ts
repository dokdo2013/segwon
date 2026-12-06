// 정적 데이터 읽기(브라우저·Pages Function 공용). fetcher만 바꿔 쓴다.
import { cellKey, nearest, inKorea, tileKeys, type BrandResult, type FarCell, type Meta, type Tile } from "./geo";

export type Fetcher = (path: string) => Promise<Response>;

export class SegwonData {
  private tiles = new Map<string, Promise<Tile | null>>();
  private far = new Map<string, Promise<FarCell | null>>();
  private tileSet: Set<string>;

  constructor(
    public meta: Meta,
    private fetcher: Fetcher,
  ) {
    this.tileSet = new Set(meta.tiles);
  }

  static async load(fetcher: Fetcher): Promise<SegwonData> {
    const r = await fetcher("/data/meta.json");
    if (!r.ok) throw new Error(`meta.json ${r.status}`);
    return new SegwonData((await r.json()) as Meta, fetcher);
  }

  private getJson<T>(cache: Map<string, Promise<T | null>>, path: string): Promise<T | null> {
    let p = cache.get(path);
    if (!p) {
      p = this.fetcher(path).then(async (r) => (r.ok ? ((await r.json()) as T) : null));
      p.catch(() => cache.delete(path));
      cache.set(path, p);
    }
    return p;
  }

  tile(key: string): Promise<Tile | null> {
    if (!this.tileSet.has(key)) return Promise.resolve(null);
    return this.getJson(this.tiles, `/data/t/${key}.json`);
  }

  farCell(key: string): Promise<FarCell | null> {
    return this.getJson(this.far, `/data/f/${key}.json`).then((x) => x ?? {});
  }

  async query(lat: number, lng: number): Promise<BrandResult[]> {
    if (!inKorea(this.meta, lat, lng)) throw new RangeError("한국 밖의 위치입니다");
    const keys = tileKeys(this.meta, lat, lng);
    const [tiles, far] = await Promise.all([
      Promise.all(keys.map((k) => this.tile(k))),
      this.farCell(cellKey(this.meta, lat, lng)),
    ]);
    return nearest(this.meta, lat, lng, tiles, far);
  }
}

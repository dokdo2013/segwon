import { describe, expect, it } from "vitest";
import {
  cellKey,
  fmtDistance,
  fmtWalk,
  haversineKm,
  nearest,
  summarize,
  tierOf,
  tierRadiusKm,
  tileKeys,
  walkMinutes,
  type FarCell,
  type Meta,
  type Tile,
} from "../src/geo";

const meta: Meta = {
  date: "2026-12-07",
  tile: { lat: 0.05, lng: 0.0625, r_km: 3 },
  cell: { lat: 0.25, lng: 0.3125 },
  bbox: [32.9, 124.0, 38.9, 132.1],
  tiles: [],
  brands: [
    { id: "mcdonalds", name: "맥도날드", label: "맥세권", category: "burger", count: 2, updated: null },
    { id: "starbucks", name: "스타벅스", label: "스세권", category: "cafe", count: 1, updated: null },
    { id: "costco", name: "코스트코", label: "코세권", category: "mart", count: 1, updated: null },
  ],
};

describe("거리·시간", () => {
  it("하버사인 거리", () => {
    // 서울시청 → 강남역 약 8.9km
    expect(haversineKm(37.5665, 126.978, 37.4979, 127.0276)).toBeCloseTo(8.83, 0);
  });
  it("도보 분과 단계", () => {
    expect(walkMinutes(0.2)).toBeCloseTo((200 * 1.3) / 67, 5);
    expect(tierOf(2.9)).toBe(3);
    expect(tierOf(3.1)).toBe(10);
    expect(tierOf(29)).toBe(30);
    expect(tierOf(31)).toBeNull();
    expect(walkMinutes(tierRadiusKm(10))).toBeCloseTo(10, 6);
  });
  it("표시 형식", () => {
    expect(fmtDistance(0.234)).toBe("234m");
    expect(fmtDistance(2.345)).toBe("2.3km");
    expect(fmtWalk(0.5)).toBe("1분 이내");
    expect(fmtWalk(75)).toBe("1시간 15분");
  });
  it("경계: 표시 분과 단계가 어긋나지 않는다", () => {
    // 515.4m = 10.0007분 → 30분 단계, 화면도 11분
    const w = walkMinutes(0.5154);
    expect(tierOf(w)).toBe(30);
    expect(fmtWalk(w)).toBe("11분");
    expect(fmtWalk(9.99)).toBe("10분");
    expect(tierOf(9.99)).toBe(10);
    expect(fmtWalk(2.1)).toBe("3분");
    expect(fmtWalk(119.5)).toBe("2시간 0분");
  });
});

describe("최근접 계산", () => {
  const lat = 37.5665;
  const lng = 126.978;
  const tile: Tile = {
    b: [0, 0, 1],
    la: [37.5675, 37.58, 37.5695],
    ln: [126.978, 126.978, 126.978],
    n: ["맥도날드 시청점", "맥도날드 먼점", "스타벅스 시청점"],
    a: ["", "", ""],
    s: [0, 0, 1],
  };
  const far: FarCell = { "2": [[37.2, 127.0, "코스트코 먼점", "", 0]] };

  it("타일 안 최근접과 먼 후보를 합친다", () => {
    const rs = nearest(meta, lat, lng, [tile], far);
    expect(rs[0].store?.name).toBe("맥도날드 시청점");
    expect(rs[0].tier).toBe(3);
    expect(rs[1].store?.suspect).toBe(true);
    expect(rs[2].store?.name).toBe("코스트코 먼점");
    expect(rs[2].tier).toBeNull();
    expect(rs[0].within[10]).toBe(1);
  });

  it("요약: 세권 수와 묶음 세권", () => {
    const sm = summarize(meta, nearest(meta, lat, lng, [tile], far));
    expect(sm.segwon.map((r) => meta.brands[r.brand].label)).toEqual(["맥세권", "스세권"]);
    expect(sm.groups).toContain("버세권");
  });

  it("타일·격자 키", () => {
    const keys = tileKeys(meta, lat, lng);
    expect(keys).toContain(`${Math.floor(lat / 0.05)}_${Math.floor(lng / 0.0625)}`);
    expect(keys.length).toBeGreaterThanOrEqual(4);
    expect(cellKey(meta, lat, lng)).toBe(`${Math.floor(lat / 0.25)}_${Math.floor(lng / 0.3125)}`);
  });
});

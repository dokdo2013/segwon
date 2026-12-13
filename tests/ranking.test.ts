import { describe, expect, it } from "vitest";
import { HEX_RADIUS_KM, hexToLatlng, hexVertices, latlngToHex } from "../src/hex";
import {
  findAdmIndex,
  fmtRankDelta,
  fmtTopPercent,
  shortSido,
  topPercentFromDist,
  topPercentFromRank,
  type AdmCellEntry,
} from "../src/ranking";

describe("육각형 격자", () => {
  it("좌표 왕복 변환과 꼭짓점 6개", () => {
    const lat = 35.1555;
    const lng = 129.0614;
    const [q, r] = latlngToHex(lat, lng);
    const [clat, clng] = hexToLatlng(q, r);
    expect(Math.abs(clat - lat) * 111.32).toBeLessThan(HEX_RADIUS_KM + 0.05);
    expect(Math.abs(clng - lng) * 90).toBeLessThan(HEX_RADIUS_KM + 0.05);
    expect(latlngToHex(clat, clng)).toEqual([q, r]);
    const verts = hexVertices(q, r);
    expect(verts).toHaveLength(6);
  });
});

describe("랭킹 백분위와 행정동 판정", () => {
  it("분포 히스토그램과 순위 기반 상위 %", () => {
    const dist = [0, 50, 30, 15, 5]; // total = 100
    expect(topPercentFromDist(4, dist, 100)).toBe(1);
    expect(topPercentFromDist(3, dist, 100)).toBe(6);
    expect(topPercentFromDist(0, dist, 100)).toBeNull();
    expect(topPercentFromRank(1, 3559)).toBe(0.1);
    expect(topPercentFromRank(18, 3559)).toBe(0.5);
    expect(fmtTopPercent(0.1)).toBe("상위 0.1%");
    expect(fmtTopPercent(4.2)).toBe("상위 4.2%");
    expect(fmtTopPercent(24.7)).toBe("상위 25%");
    expect(fmtTopPercent(null)).toBe("권역 외");
    expect(fmtRankDelta(3)).toBe("▲3");
    expect(fmtRankDelta(-2)).toBe("▼2");
    expect(fmtRankDelta(0)).toBeNull();
    expect(shortSido("전남광주통합특별시")).toBe("전남·광주");
  });

  it("폴리곤 내부와 구멍(hole) 판정", () => {
    const entries: AdmCellEntry[] = [
      [
        7,
        [126.9, 37.5, 127.0, 37.6],
        [
          [
            [
              [126.9, 37.5],
              [127.0, 37.5],
              [127.0, 37.6],
              [126.9, 37.6],
              [126.9, 37.5],
            ],
            [
              [126.94, 37.54],
              [126.96, 37.54],
              [126.96, 37.56],
              [126.94, 37.56],
              [126.94, 37.54],
            ],
          ],
        ],
      ],
    ];
    expect(findAdmIndex(37.52, 126.92, entries)).toBe(7);
    expect(findAdmIndex(37.55, 126.95, entries)).toBeNull(); // 구멍 안
    expect(findAdmIndex(37.7, 126.95, entries)).toBeNull(); // bbox 밖
  });
});

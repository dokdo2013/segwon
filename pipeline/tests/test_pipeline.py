import gzip
import json
import os
import shutil
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import build  # noqa: E402
import kakao  # noqa: E402

BRANDS = [
    {"id": "mcdonalds", "name": "맥도날드", "label": "맥세권", "category": "burger", "query": "맥도날드",
     "kakao": ["맥도날드"], "re": "^맥도날드"},
    {"id": "costco", "name": "코스트코", "label": "코세권", "category": "mart", "query": "코스트코",
     "kakao": ["코스트코코리아"], "re": "^코스트코"},
]


class MatcherTest(unittest.TestCase):
    def test_brand_field(self):
        m = kakao.BrandMatcher(BRANDS[1])
        self.assertTrue(m.match({"name": "코스트코코리아 하남점", "brandName": "코스트코코리아", "last_cate_name": "코스트코코리아"}))
        # 부속 장소(충전소)는 브랜드 필드가 달라서 빠진다
        self.assertFalse(m.match({"name": "코스트코 하남점 전기차충전소", "brandName": "전기차 충전소", "last_cate_name": "전기차 충전소"}))

    def test_name_fallback_needs_category(self):
        m = kakao.BrandMatcher(BRANDS[0])
        self.assertTrue(m.match({"name": "맥도날드 신촌점", "brandName": "", "last_cate_name": "햄버거"}))
        self.assertFalse(m.match({"name": "맥도날드 주차장", "brandName": "", "last_cate_name": "주차장"}))


class BuildTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.old = (build.RAW, build.STATE, build.OUT)
        build.RAW = os.path.join(self.tmp, "raw")
        build.STATE = os.path.join(self.tmp, "state", "stores.jsonl.gz")
        build.OUT = os.path.join(self.tmp, "out")
        os.makedirs(build.RAW)

    def tearDown(self):
        build.RAW, build.STATE, build.OUT = self.old
        shutil.rmtree(self.tmp)

    def write_raw(self, bid, rows):
        with open(os.path.join(build.RAW, f"{bid}.jsonl"), "w", encoding="utf-8") as f:
            for r in rows:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")

    def store(self, i, lat=37.5, lng=127.0):
        return {"id": str(i), "name": f"맥도날드 {i}호점", "lat": lat + i * 0.01, "lng": lng, "addr": "서울|강남구||테헤란로|1|", "jibun": ""}

    def test_closing_rule(self):
        log = lambda *a: None  # noqa: E731
        self.write_raw("mcdonalds", [self.store(i) for i in range(10)])
        st, rep = build.merge(BRANDS, "2026-12-01", log)
        build.save_state(st)
        self.assertEqual(rep["mcdonalds"]["gate"], "ok")
        self.assertEqual(rep["costco"]["gate"], "no-file")
        # 한 곳이 빠지면 suspect, 3번 연속이면 closed
        self.write_raw("mcdonalds", [self.store(i) for i in range(9)])
        for n, want in ((1, "suspect"), (2, "suspect"), (3, "closed")):
            st, _ = build.merge(BRANDS, f"2026-12-0{n + 1}", log)
            build.save_state(st)
            self.assertEqual(st["mcdonalds:9"]["status"], want)
            self.assertEqual(st["mcdonalds:9"]["miss"], n)
        self.assertEqual(st["mcdonalds:0"]["first_seen"], "2026-12-01")
        # 다시 보이면 active로 돌아온다
        self.write_raw("mcdonalds", [self.store(i) for i in range(10)])
        st, _ = build.merge(BRANDS, "2026-12-09", log)
        self.assertEqual(st["mcdonalds:9"]["status"], "active")

    def test_drop_gate(self):
        log = lambda *a: None  # noqa: E731
        self.write_raw("mcdonalds", [self.store(i) for i in range(10)])
        st, _ = build.merge(BRANDS, "2026-12-01", log)
        build.save_state(st)
        self.write_raw("mcdonalds", [self.store(i) for i in range(5)])
        st, rep = build.merge(BRANDS, "2026-12-02", log)
        self.assertEqual(rep["mcdonalds"]["gate"], "drop")
        self.assertTrue(all(r["status"] == "active" for r in st.values()))

    def test_addr_format(self):
        self.assertEqual(build.fmt_addr({"addr": "서울|강남구||테헤란로|152|"}), "서울 강남구 테헤란로 152")
        self.assertEqual(build.fmt_addr({"addr": "", "jibun": "서울 강남구 역삼동 1"}), "서울 강남구 역삼동 1")


if __name__ == "__main__":
    unittest.main()


class ShardsTest(unittest.TestCase):
    def test_plan_covers_all_and_isolates_heavy(self):
        import shards
        ids = ["cu", "gs25", "a", "b", "c", "d"]
        w = {"cu": 18000, "gs25": 17000, "a": 3000, "b": 2000, "c": 1000, "d": 500}
        out = shards.plan(ids, w, 3)
        flat = [x for s in out for x in s]
        self.assertEqual(sorted(flat), sorted(ids))
        self.assertIn(["cu"], out)
        self.assertIn(["gs25"], out)


class HexAndRankTest(unittest.TestCase):
    def test_hex_roundtrip_and_vertices(self):
        import hexgrid
        lat, lng = 37.5665, 126.9780
        q, r = hexgrid.latlng_to_hex(lat, lng)
        clat, clng = hexgrid.hex_to_latlng(int(q), int(r))
        # 육각형 중심은 원래 점과 외접 반경(515m) 이내
        self.assertLess(abs(clat - lat) * 111.32, hexgrid.HEX_RADIUS_KM + 0.05)
        self.assertLess(abs(clng - lng) * 111.32 * hexgrid.PROJ_COS, hexgrid.HEX_RADIUS_KM + 0.05)
        q2, r2 = hexgrid.latlng_to_hex(float(clat), float(clng))
        self.assertEqual((int(q), int(r)), (int(q2), int(r2)))
        verts = hexgrid.hex_vertices_latlng(int(q), int(r))
        self.assertEqual(len(verts), 6)

    def test_rank_synthetic_pipeline(self):
        import rank
        tmp = tempfile.mkdtemp()
        try:
            adm_doc = {
                "version": "2026-10-01",
                "source": "test",
                "adms": [
                    {
                        "i": 0, "cd": "1101053000", "nm": "서울특별시 종로구 사직동",
                        "sido": "서울특별시", "sgg": "종로구", "dong": "사직동",
                        "lat": 37.575, "lng": 126.97,
                        "bbox": [126.96, 37.56, 126.99, 37.59],
                        "polys": [[[[126.96, 37.56], [126.99, 37.56], [126.99, 37.59], [126.96, 37.59], [126.96, 37.56]]]],
                    },
                    {
                        "i": 1, "cd": "2623052000", "nm": "부산광역시 부산진구 부전2동",
                        "sido": "부산광역시", "sgg": "부산진구", "dong": "부전2동",
                        "lat": 35.155, "lng": 129.06,
                        "bbox": [129.04, 35.14, 129.08, 35.17],
                        "polys": [[[[129.04, 35.14], [129.08, 35.14], [129.08, 35.17], [129.04, 35.17], [129.04, 35.14]]]],
                    },
                ],
            }
            live = [
                {"key": "mcdonalds:1", "brand": "mcdonalds", "name": "맥도날드 서면", "lat": 35.155, "lng": 129.06, "addr": "부산 부산진구 서전로 1", "status": "active"},
                {"key": "costco:1", "brand": "costco", "name": "코스트코 서면", "lat": 35.1555, "lng": 129.0605, "addr": "부산 부산진구 서전로 2", "status": "active"},
                {"key": "mcdonalds:2", "brand": "mcdonalds", "name": "맥도날드 사직", "lat": 37.575, "lng": 126.97, "addr": "서울 종로구 사직로 1", "status": "active"},
            ]
            out_r = os.path.join(tmp, "rank")
            out_a = os.path.join(tmp, "adm")
            prev = {"date": "2026-12-01", "spots": {}, "dongs": {"2623052000": 2, "1101053000": 1}, "sgg": {}}
            summary, dongs, _ = rank.build_ranking(BRANDS, live, adm_doc, "2026-12-08", prev, out_r, out_a, log=lambda *a: None)
            self.assertEqual(summary["spots"][0]["segwon"], 2)
            self.assertEqual(summary["spots"][0]["dong"], "부전2동")
            self.assertEqual(len(dongs), 2)
            by_cd = {d["cd"]: d for d in dongs}
            self.assertEqual(by_cd["2623052000"]["rank"], 1)
            self.assertEqual(by_cd["2623052000"]["delta"], 1)  # 2위 → 1위 (+1)
            self.assertEqual(by_cd["1101053000"]["rank"], 2)
            self.assertEqual(by_cd["1101053000"]["delta"], -1)  # 1위 → 2위 (-1)
            self.assertTrue(os.path.exists(os.path.join(out_r, "summary.json")))
            self.assertTrue(os.path.exists(os.path.join(out_r, "dongs.json")))
            self.assertGreater(len(summary["adm_cells"]), 0)
        finally:
            shutil.rmtree(tmp)

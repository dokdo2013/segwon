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

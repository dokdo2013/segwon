"""카카오맵 웹 검색(공개 웹 검색 결과)으로 브랜드 지점을 모은다.

- 키가 필요 없는 map.kakao.com 웹 검색 엔드포인트를 쓴다.
- 검색어 하나당 최대 약 500건(15건 x 34페이지)까지만 나오므로 지역(시군구, 필요하면 읍면동)으로 나눠 검색한다.
"""
from __future__ import annotations

import json
import random
import re
import time
import urllib.parse
import urllib.request

URL = "https://search.map.kakao.com/mapsearch/map.daum"
HEADERS = {
    "Referer": "https://map.kakao.com/",
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0 Safari/537.36 segwon-bot (+https://github.com/dokdo2013/segwon)",
}
PAGE_SIZE = 15
MAX_PAGES = 34

# 브랜드 필드가 없을 때 이름으로 판단하는 경우, 이 업종일 때만 지점으로 본다(충전소·주차장·푸드코트 등 제외)
CATEGORY_CATES = {
    "conv": {"편의점"},
    "cafe": {"카페", "커피전문점", "테마카페", "디저트카페"},
    "burger": {"햄버거", "패스트푸드", "샌드위치"},
    "pizza": {"피자"},
    "chicken": {"치킨"},
    "bakery": {"제과,베이커리", "아이스크림", "도넛", "빙수", "디저트카페"},
    "food": {"분식", "죽", "중국요리", "한식"},
    "retail": {"생활용품점", "화장품", "가구판매", "신발", "문구,팬시", "잡화"},
    "mart": {"대형마트", "가구판매", "할인마트"},
    "super": {"슈퍼마켓", "식자재", "농협하나로마트"},
    "cinema": {"영화관"},
}


def search_page(query: str, page: int, retries: int = 5) -> dict:
    qs = urllib.parse.urlencode({"q": query, "msFlag": "S", "page": page, "sort": 0})
    last = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(f"{URL}?{qs}", headers=HEADERS)
            with urllib.request.urlopen(req, timeout=20) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:  # 네트워크 오류·차단은 잠깐 쉬고 다시
            last = e
            time.sleep(2.0 * (attempt + 1) + random.random())
    raise RuntimeError(f"kakao search failed: {query} p{page}: {last}")


def search_all(query: str, delay: float = 0.15):
    """검색어 하나의 모든 페이지를 돈다. (places, total)"""
    out = []
    total = 0
    for page in range(1, MAX_PAGES + 1):
        d = search_page(query, page)
        places = d.get("place") or []
        if page == 1:
            total = int(d.get("place_totalcount") or 0)
        out.extend(places)
        if len(places) < PAGE_SIZE:
            break
        time.sleep(delay)
    return out, total


_ws = re.compile(r"[\s()\[\]·.,]+")


def norm(s: str) -> str:
    return _ws.sub("", (s or "").lower())


class BrandMatcher:
    def __init__(self, brand: dict):
        self.brand = brand
        self.kakao = {norm(x) for x in brand.get("kakao", [])}
        self.re = re.compile(brand["re"]) if brand.get("re") else None
        cates = brand.get("cates") or sorted(CATEGORY_CATES.get(brand.get("category"), set()))
        self.cates = {norm(c) for c in cates}

    def match(self, place: dict) -> bool:
        bn = norm(place.get("brandName", ""))
        if bn and bn in self.kakao:
            return True
        # 브랜드 필드가 다르면, 이름이 브랜드로 시작하고 업종이 맞을 때만 인정한다
        cate = norm(place.get("last_cate_name", ""))
        if cate not in self.cates:
            return False
        return bool(self.re and self.re.search(norm(place.get("name", ""))))

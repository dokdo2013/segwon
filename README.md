# 몇세권 (segwon.kr)

지도에서 집 위치를 찍으면 **브랜드별로 가장 가까운 지점**과 걸어서 몇 분인지 보여 주고,
"맥세권·스세권·다세권" 같은 **O세권**을 판정하는 비영리 오픈소스 웹 서비스입니다.

- 서비스: https://segwon.kr
- 전국 어디든(제주·울릉·백령 포함) 위치를 고르면 60여 개 브랜드의 결과가 나옵니다.
- 두 위치 비교, 결과 링크 공유, 브랜드 분류별 보기, 전국 육각형 스팟·행정동 랭킹(`/ranking`).
- 광고·회원가입·개인정보 수집 없음.

## 판정 기준

| 단계 | 도보 시간 | 직선거리(약) |
|---|---|---|
| 초세권 | 3분 이내 | 155m |
| 세권 | 10분 이내 | 515m |
| 배달 추정권 | 30분 이내 | 1.5km |

- 도보 시간 = 직선거리 × 1.3(길 우회 추정) ÷ 분당 67m(신호 대기를 넣은 보수적 속도).
- "N세권" = 도보 10분 안에 지점이 있는 브랜드 수.
- 묶음 세권: 편의점 4사 중 하나가 3분 안이면 편세권, 카페는 커세권, 버거는 10분 안이면 버세권 등.
- 배달 추정권은 거리만 본 추정입니다. 실제 배달 여부는 매장·시간·플랫폼마다 다릅니다.
- 브랜드 줄임말 사전: [`pipeline/brands.json`](pipeline/brands.json)의 `label`.

## 데이터

- **출처**: 카카오맵 공개 웹 검색 결과. 검색어 하나는 최대 약 500건만 주므로 전국 → 시군구 → 읍면동으로 나눠 모읍니다([`pipeline/collect.py`](pipeline/collect.py)).
  카카오 장소의 브랜드 필드로 지점을 고르고, 브랜드 필드가 없을 때는 이름+업종이 맞을 때만 넣습니다(주차장·충전소·푸드코트 같은 부속 장소 제외).
- **원장과 폐점 처리**([`pipeline/build.py`](pipeline/build.py)):
  - 이번 수집에 보이면 `active`. 안 보이면 `miss+1`, 화면에 "확인 필요"(`suspect`), **연속 3번** 안 보이면 `closed`로 뺍니다.
  - 품질 게이트: 한 브랜드의 지점 수가 직전보다 30% 넘게 줄거나 수집이 실패하면 그 브랜드는 원장을 바꾸지 않습니다.
- **갱신**: 매주 월요일 03:23(KST) Cloudflare Workers Cron([`workers/refresh-cron`](workers/refresh-cron))이 GitHub Actions [`data.yml`](.github/workflows/data.yml)을 시작해 다시 모아(브랜드를 지난 지점 수 기준 10묶음으로 나눠 동시에 수집, [`pipeline/shards.py`](pipeline/shards.py)) `data` 브랜치에 올리고 배포합니다(이 레포에서 GitHub schedule 이벤트가 생성되지 않아 바꿈). 화면 아래 "데이터 기준"이 마지막 갱신일입니다.
- **참조 수**: [`pipeline/refcount.py`](pipeline/refcount.py)가 카카오 검색 총건수와 소상공인시장진흥공단 상가(상권)정보 수를 [`pipeline/reference.json`](pipeline/reference.json)에 남깁니다.

## 현황 (2026-12-07 기준)

- 브랜드 **62개**, 지점 **106,900개** (카카오맵 웹 검색, 2026-12-07 수집).
- 수록률: 공공데이터 상가(상권)정보(2026년 9월 기준 파일 `_202609.csv`)와 200m 대조로 잰 60개 브랜드 중 **50개가 80% 이상**, 중앙값 **91%**.
  - "주요 브랜드" 정의는 목표에 없어 정하지 않았고, 주요 브랜드 80% 판정은 미정입니다(지점 수 구간별 참고 값은 [`docs/COVERAGE.md`](docs/COVERAGE.md)). 브랜드별 수록 수·상가정보 수·카카오 총건수·수록률과 출처·기준일은 [`docs/COVERAGE.md`](docs/COVERAGE.md), 같은 값을 기계가 읽는 한 줄 표로는 [`docs/BRANDS.csv`](docs/BRANDS.csv)(열마다 출처·기준일 포함).
  - 대형마트(이마트·홈플러스)·커피빈·엔제리너스처럼 매장 안 입점·이름 표기가 다양한 브랜드는 낮게 나옵니다(상가정보 쪽 폐점·표기 차이도 섞여 있음).
- 전국 무작위 좌표 시험: 17개 시도 × 12곳 + 섬 12곳 = 고유 좌표 216곳(섬은 실제 시도로 셈). 최근 측정 결과는 [`docs/SMOKE.json`](docs/SMOKE.json)(측정 시각·측정한 운영 commit·응답 시간 포함)과 [`docs/SMOKE.md`](docs/SMOKE.md), 화면(지도 탭·검색·두 곳 비교·공유 링크) 확인은 [`docs/UI-CHECK.md`](docs/UI-CHECK.md). `python3 pipeline/audit.py`가 이 좌표들을 운영 API에 다시 넣어 유효성·시도별 수를 다시 센다.
- 누구나 다시 세기: `python3 pipeline/audit.py` (토큰·로컬 데이터 없이 공개 주소만 씀). 운영 `/version.json` commit = GitHub main, 운영 브랜드·지점 수, 배포된 data commit의 수록률, `docs/SMOKE.json` 좌표 216곳을 운영 API에 다시 넣은 유효성·시도별 수, 갱신 cron·폐점 규칙을 한 번에 출력하고 어긋나면 exit 1.
- 운영 화면 확인(모바일 390×844 헤드리스 Chromium): 지도 탭·주소 검색·두 곳 비교·공유 링크 다시 열기 8개 항목 통과, 페이지 오류 0. 화면 글 그대로 [`docs/UI-CHECK.md`](docs/UI-CHECK.md).
- 최근접 정확성: 무작위 3,000점에서 정적 데이터 결과와 전수 탐색 결과 불일치 0건(`pipeline/verify.py`).

## 계산 방식

서버 없이 정적 파일로 정확한 최근접을 찾습니다.

- `public/data/t/<ty>_<tx>.json`: 약 5.5km 타일마다 지점 목록. 점 주변 **반경 3km 안**은 타일만으로 정확합니다.
- `public/data/f/<cy>_<cx>.json`: 큰 격자(약 28km)마다 "반경 3km 안에 지점이 없을 수 있는" 브랜드의 최근접 후보.
  0.01° 표본점의 최근접 거리 d에 표본 간격 여유 2h를 더한 반경 안 지점을 모두 넣어, 격자 안 어느 점이든 최근접이 후보에 들어 있음을 보장합니다.
- `public/data/rank/summary.json`, `dongs.json`: 전국 육각형 구역(외접 반경 515.4m, 도보 10분 반경 일치, 인접 1링 중복 제거) 스팟 TOP 100과 최신 행정동(2026-10-01 기준 3,559동)·시군구 랭킹.
- `public/data/adm/<cy>_<cx>.json`: 큰 격자별 경량 행정동 경계(좌표 → 행정동 오프라인 판정).
- [`pipeline/verify.py`](pipeline/verify.py)가 무작위 점 수천 개로 "타일+후보" 결과와 전수 탐색 결과가 같은지 검사합니다(배포 전 필수).
- API: `GET /api/segwon?lat=37.5665&lng=126.978` (Cloudflare Pages Function, 화면과 같은 계산 코드 [`src/geo.ts`](src/geo.ts)).

## 구조

```
pipeline/   수집(collect.py)·원장/정적 데이터(build.py)·랭킹(rank.py)·검증(verify.py)·참조 수(refcount.py)
src/        웹(Vite + TypeScript, 지도 네이버 지도 NCP Maps JS v3, 실패 시 MapLibre + OpenFreeMap/OSM)
functions/  Cloudflare Pages Functions(/api/segwon, /api/search, /api/reverse)
```

## 지도

- 기본 지도는 네이버 지도(NAVER Cloud Platform Maps, Dynamic Map)입니다. 빌드 때 `VITE_NCP_MAP_KEY_ID`(공개 Client ID, 서비스 URL로 제한)를 넣습니다. CI는 저장소 변수 `NCP_MAP_KEY_ID`를 씁니다.
- 키가 없거나 인증·로딩이 실패하면 OSM 지도(MapLibre + OpenFreeMap)로 자동으로 바꿉니다. `?map=osm`으로 OSM 지도를 강제할 수 있습니다.
- 지점 이름을 누르면 네이버 지도에서 그 지점을 엽니다.

## 개발

```sh
python3 -m venv .venv && .venv/bin/pip install -r pipeline/requirements.txt
.venv/bin/python pipeline/collect.py --brands mcdonalds,starbucks
.venv/bin/python pipeline/build.py && .venv/bin/python pipeline/verify.py
npm ci && npm run dev
```

## 라이선스

코드 MIT. 지도 © NAVER Corp.(네이버 지도), 대체 지도 © OpenStreetMap 기여자, OpenFreeMap. 행정동 경계는 통계청 통계지리정보서비스(SGIS, 공공누리 제1유형) 원자료를 가공한 [vuski/admdongkor](https://github.com/vuski/admdongkor)(CC BY 4.0, 2026-10-01 기준)를 사용합니다. 지점 정보는 공개 웹 검색 결과를 정리한 것으로 정확성을 보장하지 않습니다.
잘못된 지점·폐점 제보는 이슈로 남겨 주세요.

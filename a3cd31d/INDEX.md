# 몇세권 완료 기준 증빙 (운영 a3cd31d9c1284539a961f69f73c043a9cb505dd7, data 7e23b5d)

측정 2026-12-07 10:52 KST. 운영 commit은 https://segwon.kr/version.json 으로 확인(측정 전후 a3cd31d 동일). 이 `evidence` 브랜치는 CI·배포를 건드리지 않는다. 과거 측정(778512b·eaff99c)은 다른 폴더에 따로 둔다.

| 기준 | 증빙 |
|---|---|
| 1 레포·라이선스·README·CI | main a3cd31d `LICENSE`(MIT), `README.md`(현황), Actions run 47731421350 success |
| 2 도메인·HTTPS | https://segwon.kr, https://www.segwon.kr → version.json commit a3cd31d(`UI-CHECK.md`, `UI-CHECK-www.md` 머리). 구매 기록은 비공개 KB `wiki/work/segwon-kr.md`(결제번호 58CB…741F로 가림, 예치금 17,820원, 만료 2027-12-07) |
| 3 브랜드·수록률 | `brands.json`: coverage 62행·고유 62·중복 0, 운영 meta와 ID·지점 수(106,900) 일치. 공공 분모 유효 60(80%+ 50, 중앙값 91.0%), too_few 2(abcmart 3·traders 16), 0·결측 0. 카카오 분모 유효 62(80%+ 39). 둘 중 하나 유효 62 |
| 4 지도·검색·표시 | `UI-CHECK.md`: 지도 엔진 naver 단언, 지도 탭·주소 검색 결과의 지점명·거리·도보 분·3/10/30분 구간·배달 추정·세권 이름, 결과 줄 62개 로고(이미지 54·깨짐 0). 통과 11·실패 0·페이지 오류 0 |
| 5 전국 좌표 | `coords.json`: 216 요청 → 성공·유효 고유 좌표쌍 216, 오류 0. 시도는 NCP Reverse Geocoding(area1)으로 판정: 213곳이 현행 16개 광역 지자체 전부(광주·전남은 전남광주통합특별시), 3곳 바다(판정 없음·결과 유효). 생성기 라벨(통합 전) 17개 시도. p50 493ms·p95 571ms |
| 6 갱신·기준일·폐점 | main `.github/workflows/data.yml` cron "0 18 * * 0", `pipeline/build.py` CLOSE_AFTER=3·DROP_GATE=0.30, 화면 "데이터 기준 2026-12-07"(UI-CHECK.md) |
| 7 비교·공유 | `UI-CHECK.md` 3절: A 40세권 vs B 23세권, 공유 링크를 새 창에서 열면 같은 결과 |
| 8 지출 | 카드(2005) 0원, 도메인 예치금 17,820원(예산 제외), Juice 크레딧 1건(선충전 잔액). 비공개 KB `wiki/projects/osegwon.md`·`wiki/work/segwon-kr.md` |

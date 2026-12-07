# 몇세권 완료 기준 증빙 (운영 eaff99c3203f694a5f7dfb80b91c089ea9972fa5, data 7e23b5d)

측정 시각 2026-12-07 10:27~10:30 KST. 이 브랜치(`evidence`)는 CI·배포를 건드리지 않는 증빙 전용이다. 운영 commit은 https://segwon.kr/version.json 으로 확인한다.

| 기준 | 증빙 |
|---|---|
| 1 레포·라이선스·README·CI | main eaff99c `LICENSE`(MIT), `README.md` 37~41행(현황), Actions run 47728311682 success |
| 2 도메인·HTTPS | https://segwon.kr, https://www.segwon.kr → version.json commit eaff99c. 구매 기록은 비공개 KB `wiki/work/segwon-kr.md`(결제번호 58CB…741F로 가림, 예치금 17,820원, 만료 2027-12-07) |
| 3 브랜드·수록률 | `brands.json`(이 폴더): coverage 62행·고유 62·중복 0, 운영 meta와 ID·지점 수 일치. 공공 분모 유효 60(80%+ 50, 중앙값 91.0%), too_few 2(abcmart 3, traders 16). 카카오 분모 유효 62(80%+ 39). 둘 중 하나 유효 62. README 38행, main `docs/COVERAGE.md` |
| 4 지도·검색·표시 | `UI-CHECK.md`(segwon.kr), `UI-CHECK-www.md`: 지도 엔진 naver, 지도 탭·검색 결과 지점명·거리·도보 분·3/10/30분·배달 추정·세권 이름, 실패 0·페이지 오류 0 |
| 5 전국 좌표 | `coords.json`: 216 요청 → 성공·유효 고유 좌표쌍 216, 오류 0, 측정 전후 운영 commit eaff99c 동일. 시도는 NCP Reverse Geocoding으로 판정: 213곳이 현행 16개 광역 지자체 전부(광주·전남은 전남광주통합특별시 28), 3곳 바다(판정 없음, 결과는 유효). 생성기 라벨 기준(통합 전) 17개 시도. p50 500ms·p95 554ms |
| 6 갱신·기준일·폐점 | main `.github/workflows/data.yml` 6행 cron "0 18 * * 0", `pipeline/build.py` 32·33·105행(CLOSE_AFTER=3, DROP_GATE=0.30), 화면 "데이터 기준 2026-12-07"(UI-CHECK.md) |
| 7 비교·공유 | `UI-CHECK.md` 3절: A 40세권 vs B 23세권, 공유 링크 새 창 재현 통과 |
| 8 지출 | 카드(2005) 0원(유료 서비스 미사용), 도메인 예치금 17,820원(예산 제외). 비공개 KB `wiki/projects/osegwon.md`·`wiki/work/segwon-kr.md` |

다시 돌리기: `python3 brands_recount.py <segwon clone>`, `NCP_ID=.. NCP_SECRET=.. python3 coords_audit.py <segwon clone>`, main `scripts/ui-check.mjs`.

# 원자료 재집계 대조 (2026-12-07 11:1x KST, 운영 a3cd31d9c1284539a961f69f73c043a9cb505dd7)

이 파일은 같은 태그에 있는 원자료(coords.json의 results 행, UI-CHECK*.md 본문)를 다시 읽어 요약값과 대조한 결과다. 최초 시험(10:52)과 재시험(11:00)은 따로 적고 섞지 않는다. 판정은 "파일 있음"이 아니라 아래 재계산 값으로 한다.

## 좌표 (기준: 고유 200+, 17시도, 도시·농어촌·섬)
| 항목 | 최초 `a3cd31d/coords.json` | 재시험 `a3cd31d/rerun-1100/coords.json` |
|---|---|---|
| 측정 전후 운영 commit | a3cd31d / a3cd31d | a3cd31d / a3cd31d |
| results 행 | 216 | 216 |
| error 없음·problems 없음 | 216 | 216 |
| 고유 위경도 쌍(재계산, 소수 6자리) | 216 | 216 |
| error 행(재계산) | 0 | 0 |
| sido_label 종류 | 17 | 17 |
| 도시·군·섬 | 180·24·12 | 180·24·12 |
| 지연 p50 / p95 / 최대(재계산, ms) | 493 / 569 / 855 | 520 / 587 / 714 |
| summary 기록 p50 / p95 | 493 / 571 | 520 / 588 |
| 판정 | 합격 | 합격 |

p95는 백분위 계산 방식 차이로 summary와 1~2ms 다르다(같은 원자료).

## 화면 (두 호스트, 본문에서 확인한 줄)
| 항목 | segwon.kr 10:52 `UI-CHECK.md` | www.segwon.kr 10:53 `UI-CHECK-www.md` | segwon.kr 11:00 `rerun-1100/UI-CHECK.md` |
|---|---|---|---|
| 운영 commit | a3cd31d | a3cd31d | a3cd31d |
| 비교 | A 40세권 vs B, 통과 | 같음, 통과 | 같음, 통과 |
| 공유 링크 새 창 재현 | 통과 | 통과 | 통과 |
| 로고 | 62줄 중 62(이미지 54, 깨짐 0), 통과 | 같음 | 같음 |
| 페이지 오류 / 실패 | 0 / 0 | 0 / 0 | 0 / 0 |

## 나머지 기준의 직접 근거
- CI: https://github.com/dokdo2013/segwon/actions/runs/47731421350 (CI & Deploy, push main a3cd31d, success)
- 데이터 갱신 수동 실행: https://github.com/dokdo2013/segwon/actions/runs/47703428782 (Refresh store data, workflow_dispatch, success). 정기 실행(cron "0 18 * * 0" = 월 03:00 KST)은 2026-12-08이 처음이라 아직 없음.
- 레포: public, MIT. 폐점 규칙 pipeline/build.py CLOSE_AFTER = 3, DROP_GATE = 0.30.
- 호스트: segwon.kr 200, www.segwon.kr 200, 둘 다 version.json a3cd31d. NS augustus·dayana.ns.cloudflare.com.
- 지출(비공개 KB `wiki/projects/osegwon-spend-audit.md` f50cd13d): 이 Goal의 예산 대상 신규 결제 0원. 도메인 17,820원은 호스팅케이알 예치금이라 예산에서 따로 둔다. Juice는 12-05 20:26 토스뱅크 체크 10 USD 충전(Goal 전)으로 넣어 둔 크레딧을 쓴 것이며 신규 결제 0건. 차감액·잔액은 미확인.

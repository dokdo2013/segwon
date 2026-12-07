# 본문 판독 (2026-12-07 11:3x KST) · 운영 a3cd31d9c1284539a961f69f73c043a9cb505dd7

## 읽는 법 (고정 SHA 문자 그대로)
```
cd ~/DEV_dokdo/segwon   # 객체가 이미 있다. 없으면: git fetch origin evidence
git show "3b5e1814f70af61c44b2a7fe9784186d13781137:a3cd31d/coords.json"
git show "3b5e1814f70af61c44b2a7fe9784186d13781137:a3cd31d/rerun-1100/coords.json"
```
주의: zsh에서 `$S:a3cd31d/...`처럼 변수 뒤에 바로 `:a`를 붙이면 zsh가 `:a`를 경로 수정자로 해석해 `.../<SHA>3cd31d/...`라는 엉뚱한 인자가 된다("ambiguous argument"). `"${S}:a3cd31d/..."`처럼 중괄호로 감싸거나 SHA를 문자 그대로 쓴다.

## 좌표 (각 시험 따로, 합산하지 않음)
산식: 측정값 `ms` = 맥미니에서 `GET https://segwon.kr/api/segwon?lat&lng` 왕복 벽시계 시간(밀리초, 동시 6). 백분위 `q(p) = 오름차순 ms[min(n-1, floor(n·p))]`(0부터 셈, n=216이면 p50=109번째, p95=206번째). 대상 = error 없음·problems 없음인 행. 중복 = 위경도를 소수 6자리로 반올림한 쌍.

| 항목 | 최초 10:52 `a3cd31d/coords.json` | 재시험 11:00 `a3cd31d/rerun-1100/coords.json` |
|---|---|---|
| 측정 전후 운영 commit | a3cd31d / a3cd31d | a3cd31d / a3cd31d |
| 행 / 성공·유효 | 216 / 216 | 216 / 216 |
| 고유 쌍 / 중복 쌍 / 오류 | 216 / 0 / 0 | 216 / 0 / 0 |
| 시도(sido_label) | 17개 전부 | 17개 전부 |
| 도시 / 군(농어촌) / 섬 | 180 / 24 / 12 | 180 / 24 / 12 |
| p50 / p95 / 최대 (ms) | 493 / 571 / 855 | 520 / 588 / 714 |

섬 예: 울릉도·독도·백령도·연평도. 군 예: 함안군·합천군·청도군.

## 화면 (실제 시험한 항목만)
세 파일(`a3cd31d/UI-CHECK.md` segwon.kr 10:52, `a3cd31d/UI-CHECK-www.md` www 10:53, `a3cd31d/rerun-1100/UI-CHECK.md` segwon.kr 11:00) 모두 같은 항목을 시험했고 모두 통과, 실패 0·페이지 오류 0.
1. 지도 엔진 naver 단언
2. 지도 탭(화면 20,150) → "이 곳은 N세권", 거리·도보 시간, 3/10/30분 구간, 30분 '배달 추정권', 데이터 기준일
3. 주소 검색 "울릉군청" 첫 후보 → 세권 결과
4. 두 곳 비교 강남역 vs 부산시청 → A·B 세권 수
5. 공유 링크를 새 창에서 열기 → 같은 비교 결과
6. 로고: 결과 62줄 모두 로고·머리글자 배지, 깨진 이미지 0
시험하지 않은 것: 내 위치(GPS) 버튼, 실제 휴대폰 기기.

## 나머지 기준
- main CI: run 47731421350, CI & Deploy, push, main, a3cd31d, success.
- 브랜드별 수록률(`a3cd31d/brands.json`): 브랜드 62(중복 0, 운영 meta와 ID 같음). 공공 상가정보 분모 유효 60, 80% 이상 50, 중앙값 0.9101, 분모 부족 2(abcmart·traders). 카카오 분모 유효 62, 80% 이상 39, 중앙값 0.9468.
- 자동 갱신: 수동 실행 run 47703428782(Refresh store data, workflow_dispatch) success, cron "0 18 * * 0". **정기(schedule) 실행은 미확인**(첫 실행 2026-12-08 03:00 KST).
- 지출: 비공개 KB `wiki/projects/osegwon-spend-audit.md`(ddbcb8be). 신규 결제(예산 대상) 0원. 기존 Juice 크레딧 사용 1건(원천 결제 2026-12-05 $10, Goal 전, 차감액 미확인). 도메인 예치금 17,820원은 예산 밖.

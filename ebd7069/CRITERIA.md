# 완료 기준 1~8: 직접 증거 (운영 ebd706991d4f94f78859646a2f69aec371aa5822, 2026-12-07 11:31~11:33 KST)

운영 식별: https://segwon.kr/version.json commit = GitHub main = ebd7069 (CI & Deploy run 47736034496 success). 탐침 "2f093f2"는 hana-harness 자체 commit이다(하네스 기록 "새 프로세스로 떴다(commit 2f093f2)", hana-harness main 2f093f2 #1410). segwon 레포에는 없다.
이 폴더의 파일은 모두 이번에 새로 잰 것이다: `HTTPS.txt`, `coords.json`(+`coords_audit.py`), `UI-CHECK.md`, `PAYMENT.txt`.

## 수록률 집계 (보고서 행에서 직접 읽음)
출처 행: 고정 SHA f6f3cd393ebeab448a907f8cef4f537c8938a237 `fc224d1/recompute/RECOMPUTE.md` 브랜드 62행(데이터 7e23b5d는 지금도 운영 data_commit과 같음).
- 브랜드 62(고유 62), 수록 지점 합 106,900.
- 분모 = 소상공인시장진흥공단 상가(상권)정보 `_202609.csv`. 유효(20곳 이상, 측정) 60 → 80% 이상 50, 80% 미만 10(이케아 78.4, KFC 77.6, 할리스 76.8, 노브랜드 75.8, 이마트 72.0, 폴바셋 71.8, 롯데슈퍼 68.5, 홈플러스 63.0, 엔제리너스 59.7, 커피빈 57.0%). 중앙값 91.0%.
- 소표본 제외(80% 미달로 세지 않음): ABC마트 n=3, 트레이더스 n=16. 분모 0·결측 0.
- 카카오 62개 값은 **검색 결과 건수**이지 공식 지점 수가 아니다. 공식(본사) 지점 수는 수집하지 않았다.
- **주요 브랜드 정의: 미정.** 현우님 확정 사실·KB에 정의가 없다(facts_search·kb_search 결과 없음). 앞서 #13에서 결과를 본 뒤 고른 300개 기준은 사후 선별이라 #14로 철회했다. 주요 브랜드 80% 판정은 미정.

| 기준 | 직접 증거(이번 측정) | 판정 | 미확인 |
|---|---|---|---|
| 1 레포·라이선스·README·CI | 공개 레포, MIT, main ebd7069, run 47736034496 success | 충족 | 없음 |
| 2 도메인·DNS·HTTPS | `HTTPS.txt`: segwon.kr·www HTTPS 200, TLS 검증 0, http→301 https, 인증서 CN=segwon.kr(Google Trust Services WE1, 만료 2027-03-06), NS augustus·dayana.ns.cloudflare.com | 충족 | 없음 |
| 3 브랜드 50+·수록률 | 위 절 | 50+ 충족·기록 충족 | 공식 지점 수 분모 없음, 주요 브랜드 정의 미정 |
| 4 지도 탭·검색 표시 | `UI-CHECK.md` 11:32, 통과 11·실패 0·페이지 오류 0, 로고 62/62 | 충족 | 실제 휴대폰·GPS 버튼 미시험 |
| 5 전국 200+ 좌표 | `coords.json` 11:31: 측정 전후 운영 ebd7069, 216행·고유 유효 216·오류 0, 시도 라벨 17, 도시 180·군 24·섬 12, p50 519/p95 623/최대 812ms | 충족 | 없음 |
| 6 자동 갱신·기준일·폐점 | data.yml cron "0 18 * * 0", build.py CLOSE_AFTER=3·DROP_GATE=0.30, 수동 run 47703428782 success, 화면 "데이터 기준 2026-12-07" | 코드·수동 실행 충족 | 정기(schedule) 첫 실행 2026-12-08 03:00 KST |
| 7 비교·공유 | `UI-CHECK.md` 3절(A·B 세권 수, 공유 링크 새 창 재현) | 충족 | 없음 |
| 8 지출 | `PAYMENT.txt`: 호스팅케이알 결제 58CB…741F segwon.kr, 신용카드 0원·예치금 17,820원. Juice $10.00(2026-12-05 20:26, JCE-FXGR-YA4R, Goal 전), 그 뒤 Juice 메일 없음. 폰 알림 600분: 토스뱅크 결제는 Goal 전 2건(구글 2,990원·FlightAware 1 USD)과 11:11 로밍도깨비 eSIM 0원(무관)뿐 | 예산 대상 신규 결제 0원 | Juice 시안 1건 차감액(API 미노출) |

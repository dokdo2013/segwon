# 778512b 감사 (과거판, 운영 아님)

- 대상: main 778512b45ec2fabfa85cdc57166449775ae0e9f8의 `docs/COVERAGE.md`·`docs/SMOKE.json`. 이 커밋은 Actions run 47709007593(push success)로 Pages 배포 bdbf79e8에 올라갔다(지금은 별칭 없는 과거 배포).
- `recount.txt`: `python3 recount.py 778512b`(레포 안에서 실행) 출력.
  - 브랜드: COVERAGE.md 표를 브랜드 이름으로 중복 제거하고, 출처별로 "분자>0·분모>0·비율 있음"만 유효로 센다.
  - 좌표: SMOKE.json 결과 행 중 ok=true·problems 없음·error 없음·국내 범위인 것만 남기고 위경도 쌍(소수 6자리)으로 중복을 지운다. 시도는 결과 행의 이름(섬은 실제 시도로 귀속)에서 센다.
- 한계: 778512b의 좌표 시험은 /version.json 도입(b56bb98) 전이라 측정한 운영 commit이 결과 파일에 없다. 운영판 인수 검사는 `../a3cd31d/`를 본다.

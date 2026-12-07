import json,subprocess,sys,re,collections
ISL={"울릉도":"경상북도","독도":"경상북도","백령도":"인천광역시","연평도":"인천광역시","덕적도":"인천광역시","마라도":"제주특별자치도","우도":"제주특별자치도","추자도":"제주특별자치도","흑산도":"전라남도","거문도":"전라남도","가거도":"전라남도","비금도":"전라남도"}
S17={"서울특별시","부산광역시","대구광역시","인천광역시","광주광역시","대전광역시","울산광역시","세종특별자치시","경기도","강원특별자치도","충청북도","충청남도","전북특별자치도","전라남도","경상북도","경상남도","제주특별자치도"}
show=lambda s,p: subprocess.check_output(['git','show',f'{s}:{p}']).decode()
num=lambda x: int(re.sub(r'[^0-9]','',x)) if re.search(r'\d',x) else 0
for S in sys.argv[1:]:
    full=subprocess.check_output(['git','rev-parse',S]).decode().strip()
    md=show(S,'docs/COVERAGE.md').splitlines()
    hdr=next(l for l in md if l.startswith('| 세권'));cols=[c.strip() for c in hdr.strip('|').split('|')]
    rows=[dict(zip(cols,[c.strip() for c in l.strip('|').split('|')])) for l in md if l.startswith('| ') and not l.startswith('| 세권') and not l.startswith('|---')]
    print(f"== {full} · COVERAGE.md 열 {cols} · 표 행 {len(rows)} · 고유 브랜드 {len({r['브랜드'] for r in rows})}")
    for den,pc in (('상가정보','공공 대조'),('카카오 총건수','카카오 대비')):
        seen={}
        for r in rows:
            if num(r['수록'])>0 and num(r[den])>0 and re.search(r'\d',r[pc]): seen[r['브랜드']]=num(r[pc])
        print(f"  [브랜드·{den}] 분자>0·분모>0·비율 있음 고유 {len(seen)}개 · 80%+ {sum(v>=80 for v in seen.values())}개 · 제외 {[r['브랜드'] for r in rows if r['브랜드'] not in seen]}")
    sm=json.loads(show(S,'docs/SMOKE.json'))
    res=sm['results'];sumv=sm['summary']
    good=[r for r in res if r.get('ok') is True and not r.get('problems') and not r.get('error') and 33.0<=r['lat']<=38.7 and 124.5<=r['lng']<=132.0]
    uniq={}
    for r in good: uniq.setdefault((round(r['lat'],6),round(r['lng'],6)),r)
    def sido(r):
        if r.get('sido'): return r['sido']
        p=r['name'].split(); return ISL[p[1]] if p[0]=='섬' else p[0]
    by=collections.Counter(sido(r) for r in uniq.values())
    print(f"  [좌표] SMOKE.json 행 {len(res)} · 성공·유효·국내범위 {len(good)} · 위경도 쌍 중복 제거 {len(uniq)} · 실제 시도 {len(by)}개(17개 일치 {set(by)==S17}) · 섬 {sum(r['name'].startswith('섬') for r in uniq.values())}")
    print(f"  [좌표] 시도별 {dict(sorted(by.items()))}")
    print(f"  [좌표] 측정 시각 {sumv.get('at')} · 측정 운영 commit {sumv.get('deploy_commit','(기록 없음: version.json 도입 전)')} · p50 {sumv.get('ms_p50')}ms p95 {sumv.get('ms_p95')}ms")

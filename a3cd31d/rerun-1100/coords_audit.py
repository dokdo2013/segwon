"""운영 segwon.kr에 SMOKE.json 좌표를 다시 넣고, 시도는 네이버 역지오코딩으로 독립 판정한다.
환경변수 NCP_ID, NCP_SECRET 필요(출력하지 않음). 사용: python3 geoaudit.py <repo>
"""
import collections, json, os, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

repo = sys.argv[1]
sys.path.insert(0, os.path.join(repo, "pipeline"))
import smoke  # noqa: E402

UA = {"User-Agent": "segwon-geoaudit", "Cache-Control": "no-cache"}
get = lambda u, h=UA: json.loads(urllib.request.urlopen(urllib.request.Request(u, headers=h), timeout=30).read())
ver = get("https://segwon.kr/version.json")
t_start = time.strftime("%Y-%m-%d %H:%M:%S")
smoke.META.update(get("https://segwon.kr/data/meta.json"))
pts = get(f"https://raw.githubusercontent.com/dokdo2013/segwon/{ver['commit']}/docs/SMOKE.json")["results"]
NH = {"x-ncp-apigw-api-key-id": os.environ["NCP_ID"], "x-ncp-apigw-api-key": os.environ["NCP_SECRET"]}
NORM = {"전라남도": "전라남도", "광주광역시": "광주광역시"}


def rgeo(lat, lng):
    q = urllib.parse.urlencode({"coords": f"{lng},{lat}", "output": "json", "orders": "legalcode,admcode"})
    for u in (f"https://maps.apigw.ntruss.com/map-reversegeocode/v2/gc?{q}", f"https://naveropenapi.apigw.ntruss.com/map-reversegeocode/v2/gc?{q}"):
        try:
            d = get(u, NH)
            rs = d.get("results") or []
            if rs:
                return rs[0]["region"]["area1"]["name"]
            return None
        except Exception:
            continue
    return "ERR"


def one(p):
    t = time.time()
    try:
        d = get(f"https://segwon.kr/api/segwon?lat={p['lat']:.6f}&lng={p['lng']:.6f}")
        ms = round((time.time() - t) * 1000)
        prob = smoke.check(d, p["lat"], p["lng"])
        err = None
    except Exception as e:
        ms, prob, err = round((time.time() - t) * 1000), [], str(e)[:80]
    return {**p, "ms": ms, "problems": prob, "error": err, "rg": rgeo(p["lat"], p["lng"])}


with ThreadPoolExecutor(6) as ex:
    res = list(ex.map(one, pts))
uniq = {(round(r["lat"], 6), round(r["lng"], 6)) for r in res}
good = [r for r in res if not r["error"] and not r["problems"]]
rg_ok = [r for r in good if r["rg"] not in (None, "ERR")]
by = collections.Counter(r["rg"] for r in rg_ok)
agree = sum(1 for r in rg_ok if r["rg"] == r.get("sido"))
ms = sorted(r["ms"] for r in good)
q = lambda p: ms[min(len(ms) - 1, int(len(ms) * p))]
print(f"[운영] commit {ver['commit']} data {ver['data_commit']} · 요청 {len(res)} · 고유 좌표 {len(uniq)} · 성공+유효 {len(good)} · 오류 {sum(1 for r in res if r['error'])} · 유효성 문제 {sum(1 for r in res if r['problems'])}")
print(f"[지연] p50 {q(.5)}ms · p95 {q(.95)}ms · 최대 {ms[-1]}ms")
print(f"[역지오코딩] 성공 응답 중 시도 판정 {len(rg_ok)} · 판정 없음(바다·경계) {sum(1 for r in good if r['rg'] is None)} · API 오류 {sum(1 for r in good if r['rg'] == 'ERR')} · 생성기 시도와 일치 {agree}")
print(f"[역지오코딩 시도] {len(by)}개: " + " · ".join(f"{k} {v}" for k, v in sorted(by.items())))
miss = [f"{r['name']}→{r['rg']}" for r in rg_ok if r["rg"] != r.get("sido")]
print(f"[불일치] {miss[:10]}")
nogeo = [r["name"] for r in good if r["rg"] in (None, "ERR")]
print(f"[판정 없음] {nogeo[:15]}")
ver2 = get("https://segwon.kr/version.json")
summary = {"started_kst": t_start, "deploy_commit_before": ver["commit"], "deploy_commit_after": ver2["commit"], "data_commit": ver["data_commit"],
  "points_source": f"docs/SMOKE.json@{ver['commit']}", "requests": len(res), "unique_pairs": len(uniq), "valid": len(good),
  "valid_unique_pairs": len({(round(r["lat"],6),round(r["lng"],6)) for r in good}),
  "errors": sum(1 for r in res if r["error"]), "invalid": sum(1 for r in res if r["problems"]),
  "ms_p50": q(.5), "ms_p95": q(.95), "ms_max": ms[-1],
  "sido_by_naver_reverse_geocoding": dict(sorted(by.items())), "sido_judged": len(rg_ok), "sido_unjudged": nogeo,
  "label_agree": agree, "label_mismatch": miss}
for r in res:
    r["sido_label"] = r.pop("sido", None); r["sido_naver_rg"] = r.pop("rg")
json.dump({"summary": summary, "results": res}, open("coords.json", "w"), ensure_ascii=False, indent=1)
print(json.dumps({k: v for k, v in summary.items() if k not in ("label_mismatch",)}, ensure_ascii=False))

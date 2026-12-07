"""배포된 data commit의 coverage.json·reference.json과 운영 meta.json으로 브랜드를 출처별로 센다."""
import json, subprocess, sys, urllib.request, collections, statistics
repo = sys.argv[1]
U = lambda u: json.loads(urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "segwon-ev", "Cache-Control": "no-cache"}), timeout=30).read())
ver = U("https://segwon.kr/version.json"); meta = U("https://segwon.kr/data/meta.json")
D = ver["data_commit"]
show = lambda p: json.loads(subprocess.check_output(["git", "-C", repo, "show", f"{D}:{p}"]))
cov = show("state/coverage.json"); ref = show("state/reference.json")
ids = [r["id"] for r in cov["brands"]]; mids = [b["id"] for b in meta["brands"]]
dup = [k for k, v in collections.Counter(ids).items() if v > 1]
out = {"deploy_commit": ver["commit"], "data_commit": D, "meta_date": meta["date"],
       "coverage_rows": len(ids), "coverage_unique_ids": len(set(ids)), "coverage_dup_ids": dup,
       "meta_unique_ids": len(set(mids)), "ids_equal": set(ids) == set(mids),
       "stores_meta": sum(b["count"] for b in meta["brands"]),
       "brands_with_stores": sum(1 for b in meta["brands"] if b["count"] > 0)}
mb = {b["id"]: b for b in meta["brands"]}
rows = []
for r in cov["brands"]:
    m = mb.get(r["id"], {})
    pub = r.get("public"); kt = r.get("kakao_total")
    def cls(den, val, minn):
        if den is None: return "missing"
        if den == 0: return "zero"
        if den < minn: return "too_few"
        if val is None: return "missing_ratio"
        return "valid"
    rows.append({"id": r["id"], "name": r["name"], "ours_meta": m.get("count"), "ours_cov": r["ours"],
                 "public_den": pub, "public_cls": cls(pub, r.get("recall_public"), 20), "public_ratio": r.get("recall_public"),
                 "kakao_den": kt, "kakao_cls": cls(kt, r.get("vs_kakao"), 1), "kakao_ratio": r.get("vs_kakao")})
for src in ("public", "kakao"):
    c = collections.Counter(x[f"{src}_cls"] for x in rows)
    valid = [x for x in rows if x[f"{src}_cls"] == "valid" and (x["ours_meta"] or 0) > 0]
    v = [x[f"{src}_ratio"] for x in valid]
    out[src] = {"classes": dict(c), "valid_unique_ids": len({x["id"] for x in valid}),
                "ge80": sum(1 for t in v if t >= 0.8), "median": round(statistics.median(v), 4),
                "not_valid": {x["id"]: x[f"{src}_cls"] for x in rows if x[f"{src}_cls"] != "valid"}}
out["either_valid_unique_ids"] = len({x["id"] for x in rows if "valid" in (x["public_cls"], x["kakao_cls"])})
out["count_mismatch_meta_vs_cov"] = [x["id"] for x in rows if x["ours_meta"] != x["ours_cov"]]
out["reference_sources"] = {"kakao_date": ref.get("kakao_date"), "public": "소상공인시장진흥공단 상가(상권)정보 2026-09-30(202609)", "public_match": "200m"}
out["rows"] = rows
json.dump(out, open("brands.json", "w"), ensure_ascii=False, indent=1)
print(json.dumps({k: v for k, v in out.items() if k != "rows"}, ensure_ascii=False))

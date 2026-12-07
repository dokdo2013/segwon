"""수록률 독립 재계산 (coverage.py를 import하지 않고 같은 정의를 다시 구현).

입력(모두 고정 SHA):
  CODE  = main 커밋(brands.json·reference.json·COVERAGE.md·kakao.norm)
  DATA  = data 브랜치 커밋(public/data/meta.json·t/*.json = 운영 배포 지점, state/coverage.json)
  SANGGA= 상가(상권)정보 CSV 폴더(_202609.csv)
출력: recompute.json, RECOMPUTE.md (stdout에 요약)
"""
import csv, glob, json, os, re, subprocess, sys, statistics, importlib.util
import numpy as np
from scipy.spatial import cKDTree

REPO, CODE, DATA, SANGGA, OUT = sys.argv[1:6]
git = lambda ref, path: subprocess.check_output(["git", "-C", REPO, "show", f"{ref}:{path}"])
brands = json.loads(git(CODE, "pipeline/brands.json"))
ref = json.loads(git(CODE, "pipeline/reference.json"))
cov_md = git(CODE, "docs/COVERAGE.md").decode()
readme = git(CODE, "README.md").decode()
meta = json.loads(git(DATA, "public/data/meta.json"))
cov_json = {x["id"]: x for x in json.loads(git(DATA, "state/coverage.json"))["brands"]}

# kakao.norm 만 가져온다(이름 정규화 규칙)
tmp = os.path.join(OUT, "_kakao.py"); open(tmp, "wb").write(git(CODE, "pipeline/kakao.py"))
spec = importlib.util.spec_from_file_location("kakao_fixed", tmp); kakao = importlib.util.module_from_spec(spec); spec.loader.exec_module(kakao)
os.remove(tmp)

# 운영 배포 지점(타일)
ours = {}
tiles = subprocess.check_output(["git", "-C", REPO, "ls-tree", "--name-only", f"{DATA}:public/data/t"]).decode().split()
for t in tiles:
    d = json.loads(git(DATA, f"public/data/t/{t}"))
    for b, la, ln in zip(d["b"], d["la"], d["ln"]):
        ours.setdefault(meta["brands"][b]["id"], []).append((la, ln))

anch = {b["id"]: re.compile(b["re"]) for b in brands}
loose = {b["id"]: re.compile(b["re"].lstrip("^")) for b in brands}
pa = {k: [] for k in anch}; pl = {k: [] for k in anch}
files = sorted(glob.glob(os.path.join(SANGGA, "*.csv")))
editions = sorted({m.group(1) for f in files if (m := re.search(r"_(\d{6})\.csv$", f))})
rows_read = 0
for f in files:
    with open(f, encoding="utf-8-sig", newline="") as fh:
        r = csv.reader(fh); next(r)
        for row in r:
            try:
                lng, lat = float(row[37]), float(row[38])
            except (ValueError, IndexError):
                continue
            rows_read += 1
            n = kakao.norm(row[1])
            for k, p in anch.items():
                if p.search(n): pa[k].append((lat, lng)); break
            for k, p in loose.items():
                if p.search(n): pl[k].append((lat, lng)); break

KM = 111.32; COS = np.cos(np.radians(36.0))
proj = lambda pts: np.stack([np.asarray([p[1] for p in pts]) * KM * COS, np.asarray([p[0] for p in pts]) * KM], axis=-1)

# COVERAGE.md 표 파싱
tbl = {}
for line in cov_md.splitlines():
    if line.startswith("| ") and not line.startswith("| 세권"):
        c = [x.strip() for x in line.strip().strip("|").split("|")]
        tbl[c[1]] = c

res = []
for b in brands:
    i = b["id"]; mine = ours.get(i, [])
    pub, mode = pa[i], "prefix"
    if len(pub) < 0.3 * max(1, len(mine)) and len(pl[i]) > len(pub):
        pub, mode = pl[i], "contains"
    recall = None
    if mine and len(pub) >= 20:
        d, _ = cKDTree(proj(mine)).query(proj(pub), k=1)
        recall = float((d * 1000 <= 200).mean())
    kt = (ref["brands"].get(i) or {}).get("kakao_total")
    if kt is None: kcls = "missing"
    elif kt == 0: kcls = "zero"
    else: kcls = "valid"
    if len(pub) == 0: pcls = "zero"
    elif len(pub) < 20: pcls = "too_few(<20)"
    else: pcls = "valid"
    t = tbl.get(b["name"])
    pct = lambda x: "-" if x is None else f"{x*100:.0f}%"
    r = {
        "id": i, "name": b["name"], "label": b["label"], "category": b["category"],
        "ours": len(mine), "meta_count": next(x["count"] for x in meta["brands"] if x["id"] == i),
        "public_denominator": len(pub), "public_match": mode, "public_class": pcls,
        "recall_public": recall, "public_ge80": None if recall is None else recall >= 0.8,
        "kakao_search_total": kt, "kakao_class": kcls,
        "vs_kakao": (len(mine) / kt) if kt else None,
        "count_ratio_vs_public": (len(mine) / len(pub)) if pub else None,
    }
    # 고정 표·coverage.json과 대조
    cj = cov_json[i]
    r["match_table"] = bool(t) and [t[2], t[3].rstrip("*"), t[4], t[5], t[6]] == [
        f"{len(mine):,}", f"{len(pub):,}", pct(recall), f"{kt:,}" if kt else "-", pct(r["vs_kakao"])]
    r["match_table_star"] = bool(t) and t[3].endswith("*") == (mode == "contains")
    r["match_coverage_json"] = (cj["ours"], cj["public"], cj["public_match"], None if cj["recall_public"] is None else round(cj["recall_public"], 6)) == (len(mine), len(pub), mode, None if recall is None else round(recall, 6))
    res.append(r)

valid = [r for r in res if r["recall_public"] is not None]
summary = {
    "code_commit": CODE, "data_commit": DATA, "meta_date": meta["date"], "sangga_edition": editions,
    "sangga_files": len(files), "sangga_rows_with_coords": rows_read, "kakao_search_date": ref.get("kakao_date"),
    "brands": len(res), "unique_ids": len({r["id"] for r in res}), "stores_total": sum(r["ours"] for r in res),
    "public": {"valid": len(valid), "ge80": sum(r["public_ge80"] for r in valid), "lt80": sum(not r["public_ge80"] for r in valid),
               "median": round(statistics.median(r["recall_public"] for r in valid), 4),
               "not_valid": {r["name"]: f"{r['public_class']} (n={r['public_denominator']})" for r in res if r["recall_public"] is None},
               "lt80_list": {r["name"]: round(r["recall_public"], 3) for r in valid if not r["public_ge80"]}},
    "kakao": {"valid": sum(r["kakao_class"] == "valid" for r in res), "zero_or_missing": [r["name"] for r in res if r["kakao_class"] != "valid"],
              "ge80": sum(1 for r in res if r["vs_kakao"] and r["vs_kakao"] >= 0.8)},
    "mismatch_table": [r["name"] for r in res if not (r["match_table"] and r["match_table_star"])],
    "mismatch_coverage_json": [r["name"] for r in res if not r["match_coverage_json"]],
    "meta_vs_tiles": [r["name"] for r in res if r["ours"] != r["meta_count"]],
    "readme_claim_60_50_91": "60개 브랜드 중 **50개가 80% 이상**, 중앙값 **91%**" in readme,
}
json.dump({"summary": summary, "brands": res}, open(os.path.join(OUT, "recompute.json"), "w"), ensure_ascii=False, indent=1)
print(json.dumps(summary, ensure_ascii=False, indent=1))

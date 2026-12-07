import "./style.css";
import { createMap, type MapView, type PinId, type Ring, type StoreDot } from "./mapview";
import { SegwonData } from "./data";
import {
  fmtDistance,
  fmtWalk,
  summarize,
  tierRadiusKm,
  type BrandResult,
  type Meta,
  type Tier,
} from "./geo";

interface Pin {
  lat: number;
  lng: number;
  title: string;
  results?: BrandResult[];
}

const CAT_NAMES: Record<string, string> = {
  conv: "편의점",
  cafe: "카페",
  burger: "버거·샌드위치",
  pizza: "피자",
  chicken: "치킨",
  bakery: "빵·디저트",
  food: "분식·식사",
  retail: "생활·쇼핑",
  mart: "대형마트",
  super: "슈퍼마켓",
  cinema: "영화관",
};

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const resultEl = $<HTMLDivElement>("result");
const pins: Partial<Record<PinId, Pin>> = {};
let active: PinId = "a";
let data: SegwonData;
let meta: Meta;
let catFilter = "all";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function toast(msg: string) {
  const t = $<HTMLDivElement>("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout((toast as any).timer);
  (toast as any).timer = setTimeout(() => (t.hidden = true), 2200);
}

// ---------- 지도 ----------
let map: MapView | undefined;
const TIER_COLOR: Record<Tier, string> = { 3: "#ff6b35", 10: "#2f80ed", 30: "#8e8e93" };

function drawOverlays() {
  if (!map) return;
  const rings: Ring[] = [];
  const dots: StoreDot[] = [];
  for (const id of ["a", "b"] as PinId[]) {
    const p = pins[id];
    if (!p) continue;
    for (const t of [3, 10] as Tier[]) rings.push({ lat: p.lat, lng: p.lng, km: tierRadiusKm(t), color: TIER_COLOR[t] });
    for (const r of p.results ?? []) {
      if (!r.store || r.tier === null || r.tier === 30) continue;
      const b = meta.brands[r.brand];
      if (catFilter !== "all" && b.category !== catFilter) continue;
      dots.push({
        lat: r.store.lat,
        lng: r.store.lng,
        color: TIER_COLOR[r.tier],
        label: b.label,
        name: r.store.name,
        info: `${b.label} · ${fmtDistance(r.km)} · 도보 ${fmtWalk(r.walkMin)}`,
      });
    }
  }
  map.setOverlays(rings, dots);
}

// ---------- 핀 ----------
async function setPin(id: PinId, lat: number, lng: number, title: string, fly = false) {
  map?.setPin(id, lat, lng, (la, ln) => setPin(id, la, ln, "옮긴 위치"));
  const pin: Pin = { lat, lng, title };
  pins[id] = pin;
  if (fly) map?.flyTo(lat, lng, 15);
  resultEl.innerHTML = `<p class="loading">세권을 계산하는 중…</p>`;
  try {
    pin.results = await data.query(lat, lng);
  } catch (e) {
    pin.results = undefined;
    pins[id] = undefined;
    map?.removePin(id);
    resultEl.innerHTML = `<p class="error">${esc(e instanceof RangeError ? e.message : "결과를 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.")}</p>`;
    return;
  }
  if (pins[id] !== pin) return; // 그 사이 다른 위치를 골랐다
  syncUrl();
  render();
  drawOverlays();
  if (title === "지도에서 고른 위치" || title === "옮긴 위치") reverseName(pin);
}

async function reverseName(pin: Pin) {
  try {
    const r = await fetch(`/api/reverse?lat=${pin.lat}&lng=${pin.lng}`);
    if (!r.ok) return;
    const j = (await r.json()) as { name?: string };
    if (j.name && pins.a === pin) pin.title = j.name;
    if (j.name && pins.b === pin) pin.title = j.name;
    render();
  } catch {
    /* 주소를 못 얻어도 결과는 그대로 */
  }
}

function setActive(id: PinId) {
  active = id;
  $("pinA").classList.toggle("active", id === "a");
  $("pinB").classList.toggle("active", id === "b");
  if (id === "b" && !pins.b) toast("지도를 눌러 비교할 B 위치를 고르세요");
}

$("pinA").addEventListener("click", () => setActive("a"));
$("pinB").addEventListener("click", () => setActive("b"));
$("locate").addEventListener("click", () => {
  if (!navigator.geolocation) return toast("이 브라우저는 위치를 지원하지 않습니다");
  navigator.geolocation.getCurrentPosition(
    (p) => setPin(active, p.coords.latitude, p.coords.longitude, "내 위치", true),
    () => toast("위치 권한이 없어 내 위치를 쓸 수 없습니다"),
    { enableHighAccuracy: true, timeout: 8000 },
  );
});

// ---------- 결과 화면 ----------
function chip(r: BrandResult): string {
  const b = meta.brands[r.brand];
  return `<span class="chip t${r.tier}" title="${esc(b.name)} ${fmtWalk(r.walkMin)}">${esc(b.label)}</span>`;
}

/** 지점을 네이버 지도에서 연다(지점명 검색, 지도 중심은 지점 좌표). */
function naverLink(r: BrandResult): string {
  if (!r.store) return "";
  const c = `${r.store.lng.toFixed(7)},${r.store.lat.toFixed(7)},17,0,0,0,dh`;
  return `https://map.naver.com/p/search/${encodeURIComponent(r.store.name)}?c=${c}`;
}

function row(r: BrandResult): string {
  const b = meta.brands[r.brand];
  const s = r.store;
  const tierTxt = r.tier === 3 ? "초세권" : r.tier === 10 ? "세권" : r.tier === 30 ? "배달 추정" : "";
  const count = r.within[10] > 1 ? `<span class="cnt">10분 안 ${r.within[10]}곳</span>` : "";
  return `<li class="row t${r.tier ?? "x"}">
    <div class="rl"><b class="lbl">${esc(b.label)}</b><span class="tier">${tierTxt}</span></div>
    <div class="rm">
      <div class="bn">${esc(b.name)} ${count}</div>
      <div class="sn">${s ? `<a href="${naverLink(r)}" target="_blank" rel="noopener">${esc(s.name)}</a>${s.suspect ? ' <span class="warn" title="최근 수집에서 보이지 않았습니다">확인 필요</span>' : ""}` : "지점 없음"}</div>
    </div>
    <div class="rr"><b>${fmtWalk(r.walkMin)}</b><span>${fmtDistance(r.km)}</span></div>
  </li>`;
}

function catTabs(): string {
  const cats = ["all", ...Object.keys(CAT_NAMES)];
  return `<div class="cats">${cats
    .map((c) => `<button type="button" data-cat="${c}" class="${c === catFilter ? "on" : ""}">${c === "all" ? "전체" : CAT_NAMES[c]}</button>`)
    .join("")}</div>`;
}

function filtered(rs: BrandResult[]): BrandResult[] {
  return rs.filter((r) => catFilter === "all" || meta.brands[r.brand].category === catFilter);
}

function renderSingle(p: Pin): string {
  const rs = p.results!;
  const sm = summarize(meta, rs);
  const head = sm.segwon.length
    ? `<h2>이 곳은 <b>${sm.segwon.length}세권</b></h2>`
    : `<h2>걸어서 10분 안에는 세권이 없어요</h2>`;
  const groups = sm.groups.length ? `<div class="groups">${sm.groups.map((g) => `<span class="grp">${g}</span>`).join("")}</div>` : "";
  const chips = sm.segwon.length ? `<div class="chips">${sm.segwon.map(chip).join("")}</div>` : "";
  const list = filtered([...rs].sort((a, b) => a.walkMin - b.walkMin));
  const sec = (title: string, items: BrandResult[]) =>
    items.length ? `<h3>${title} <small>${items.length}</small></h3><ul class="rows">${items.map(row).join("")}</ul>` : "";
  return `<div class="place"><span class="pdot pin-a">A</span> ${esc(p.title)}</div>
    ${head}${groups}${chips}
    <div class="actions"><button type="button" id="share">결과 공유</button><button type="button" id="cmp">${pins.b ? "B와 비교 중" : "다른 집과 비교"}</button></div>
    ${catTabs()}
    ${sec("도보 3분 · 초세권", list.filter((r) => r.tier === 3))}
    ${sec("도보 10분 · 세권", list.filter((r) => r.tier === 10))}
    ${sec("30분 · 배달 추정권", list.filter((r) => r.tier === 30))}
    ${sec("그보다 멀어요", list.filter((r) => r.tier === null && r.store))}
    <p class="note">도보 시간은 직선거리×1.3을 분당 67m로 나눈 추정입니다. 배달 가능 여부는 매장마다 다릅니다.</p>`;
}

function renderCompare(a: Pin, b: Pin): string {
  const ra = a.results!;
  const rb = b.results!;
  const sa = summarize(meta, ra);
  const sb = summarize(meta, rb);
  let winA = 0;
  let winB = 0;
  const rows = filtered(ra)
    .map((x, i) => [x, rb[i]] as const)
    .sort((p, q) => Math.min(p[0].walkMin, p[1].walkMin) - Math.min(q[0].walkMin, q[1].walkMin))
    .map(([x, y]) => {
      const bm = meta.brands[x.brand];
      const better = Math.abs(x.walkMin - y.walkMin) < 0.5 ? 0 : x.walkMin < y.walkMin ? 1 : 2;
      if (better === 1) winA++;
      if (better === 2) winB++;
      return `<tr><th>${esc(bm.label)}<small>${esc(bm.name)}</small></th>
        <td class="t${x.tier ?? "x"} ${better === 1 ? "win" : ""}">${fmtWalk(x.walkMin)}</td>
        <td class="t${y.tier ?? "x"} ${better === 2 ? "win" : ""}">${fmtWalk(y.walkMin)}</td></tr>`;
    })
    .join("");
  return `<h2>A <b>${sa.segwon.length}세권</b> vs B <b>${sb.segwon.length}세권</b></h2>
    <div class="cmp-head">
      <div><span class="pdot pin-a">A</span> ${esc(a.title)}<div class="chips">${sa.segwon.map(chip).join("") || "-"}</div></div>
      <div><span class="pdot pin-b">B</span> ${esc(b.title)}<div class="chips">${sb.segwon.map(chip).join("") || "-"}</div></div>
    </div>
    <p class="score">더 가까운 브랜드: A ${winA}개 · B ${winB}개</p>
    <div class="actions"><button type="button" id="share">비교 공유</button><button type="button" id="clearB">비교 끝내기</button></div>
    ${catTabs()}
    <table class="cmp"><thead><tr><th>브랜드</th><th>A 도보</th><th>B 도보</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function render() {
  const a = pins.a?.results ? pins.a : undefined;
  const b = pins.b?.results ? pins.b : undefined;
  if (a && b) resultEl.innerHTML = renderCompare(a, b);
  else if (a || b) resultEl.innerHTML = renderSingle((a ?? b)!);
  else return;
  resultEl.querySelectorAll<HTMLButtonElement>(".cats button").forEach((btn) =>
    btn.addEventListener("click", () => {
      catFilter = btn.dataset.cat!;
      render();
      drawOverlays();
    }),
  );
  resultEl.querySelector("#share")?.addEventListener("click", share);
  resultEl.querySelector("#cmp")?.addEventListener("click", () => setActive("b"));
  resultEl.querySelector("#clearB")?.addEventListener("click", () => {
    map?.removePin("b");
    pins.b = undefined;
    setActive("a");
    syncUrl();
    render();
    drawOverlays();
  });
  $("sheet").classList.add("has-result");
}

// ---------- 주소·공유 ----------
function fmtPt(p: Pin) {
  return `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;
}

function syncUrl() {
  const u = new URL(location.href);
  u.search = "";
  if (pins.a) {
    u.searchParams.set("a", fmtPt(pins.a));
    if (pins.a.title) u.searchParams.set("an", pins.a.title.slice(0, 40));
  }
  if (pins.b) {
    u.searchParams.set("b", fmtPt(pins.b));
    if (pins.b.title) u.searchParams.set("bn", pins.b.title.slice(0, 40));
  }
  history.replaceState(null, "", u);
}

async function share() {
  syncUrl();
  const a = pins.a;
  const parts: string[] = [];
  if (a?.results) {
    const s = summarize(meta, a.results);
    parts.push(`${pins.b ? "A " : ""}${a.title}: ${s.segwon.length}세권 ${s.segwon.slice(0, 8).map((r) => meta.brands[r.brand].label).join("·")}`);
  }
  const b = pins.b;
  if (b?.results) {
    const s = summarize(meta, b.results);
    parts.push(`B ${b.title}: ${s.segwon.length}세권 ${s.segwon.slice(0, 8).map((r) => meta.brands[r.brand].label).join("·")}`);
  }
  const text = `몇세권 결과\n${parts.join("\n")}`;
  const url = location.href;
  showShareBox(text, url);
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share({ title: "몇세권", text, url });
      return;
    } catch {
      /* 취소하면 아래 공유 상자를 쓴다 */
    }
  }
}

/** 결과 아래에 공유 문구·링크 상자를 보여 준다(클립보드 권한이 없어도 링크를 고를 수 있게). */
function showShareBox(text: string, url: string) {
  resultEl.querySelector(".sharebox")?.remove();
  const box = document.createElement("div");
  box.className = "sharebox";
  box.innerHTML = `<pre class="share-text"></pre><div class="share-row"><input id="shareUrl" readonly /><button type="button" id="copyLink">링크 복사</button></div>`;
  box.querySelector("pre")!.textContent = text;
  const inp = box.querySelector<HTMLInputElement>("#shareUrl")!;
  inp.value = url;
  inp.addEventListener("focus", () => inp.select());
  box.querySelector("#copyLink")!.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      toast("결과 링크를 복사했습니다");
    } catch {
      inp.focus();
      inp.select();
      toast("링크를 길게 눌러 복사하세요");
    }
  });
  resultEl.querySelector(".actions")?.after(box);
}

// ---------- 검색 ----------
interface Hit {
  name: string;
  addr: string;
  lat: number;
  lng: number;
}
const sug = $<HTMLUListElement>("suggest");
$("search").addEventListener("submit", async (e) => {
  e.preventDefault();
  const q = $<HTMLInputElement>("q").value.trim();
  if (!q) return;
  sug.hidden = false;
  sug.innerHTML = `<li class="muted">찾는 중…</li>`;
  try {
    const r = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
    const hits = ((await r.json()) as { items: Hit[] }).items ?? [];
    if (!hits.length) {
      sug.innerHTML = `<li class="muted">검색 결과가 없습니다</li>`;
      return;
    }
    sug.innerHTML = hits
      .map((h, i) => `<li><button type="button" data-i="${i}"><b>${esc(h.name)}</b><span>${esc(h.addr)}</span></button></li>`)
      .join("");
    sug.querySelectorAll<HTMLButtonElement>("button").forEach((btn) =>
      btn.addEventListener("click", () => {
        const h = hits[Number(btn.dataset.i)];
        sug.hidden = true;
        $<HTMLInputElement>("q").blur();
        setPin(active, h.lat, h.lng, h.name, true);
      }),
    );
  } catch {
    sug.innerHTML = `<li class="muted">검색에 실패했습니다</li>`;
  }
});
document.addEventListener("click", (e) => {
  if (!(e.target as HTMLElement).closest(".top")) sug.hidden = true;
});

// ---------- 시작 ----------
function parsePt(v: string | null): [number, number] | null {
  if (!v) return null;
  const [la, ln] = v.split(",").map(Number);
  return Number.isFinite(la) && Number.isFinite(ln) ? [la, ln] : null;
}

(async () => {
  const mapReady = createMap("map")
    .then((m) => {
      map = m;
      m.onClick((lat, lng) => {
        if (meta) setPin(active, lat, lng, "지도에서 고른 위치");
      });
      drawOverlays();
    })
    .catch(() => toast("지도를 불러오지 못했습니다. 주소 검색은 쓸 수 있습니다"));
  try {
    data = await SegwonData.load((p) => fetch(p));
  } catch {
    resultEl.innerHTML = `<p class="error">데이터를 불러오지 못했습니다.</p>`;
    return;
  }
  meta = data.meta;
  const n = meta.brands.filter((b) => b.count > 0).length;
  const total = meta.brands.reduce((s, b) => s + b.count, 0);
  $("dataDate").textContent = `데이터 기준 ${meta.date} · ${n}개 브랜드 ${total.toLocaleString("ko-KR")}개 지점`;
  await mapReady;
  const q = new URLSearchParams(location.search);
  const a = parsePt(q.get("a"));
  const b = parsePt(q.get("b"));
  if (a) await setPin("a", a[0], a[1], q.get("an") || "공유된 위치", !b);
  if (b) {
    await setPin("b", b[0], b[1], q.get("bn") || "공유된 위치 B");
    if (a) map?.fitBounds(a, b);
  }
})();

import "./style.css";
import { createMap, type MapView, type PinId, type Ring, type StoreDot } from "./mapview";
import { SegwonData } from "./data";
import { BRAND_UI } from "./brand-ui";
import { Sheet } from "./sheet";
import {
  fmtDistance,
  fmtWalk,
  summarize,
  tierRadiusKm,
  type BrandResult,
  type Meta,
} from "./geo";

interface Pin {
  lat: number;
  lng: number;
  title: string;
  results?: BrandResult[];
  /** 기기 위치(내 위치)로 고른 핀: 주소창·서버로 좌표를 보내지 않는다 */
  mine?: boolean;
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
const sheet = new Sheet("sheet", "sheetGrip", ".top-header");
const pins: Partial<Record<PinId, Pin>> = {};
let active: PinId = "a";
let data: SegwonData;
let meta: Meta;
let catFilter = "all";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

let toastTimer: ReturnType<typeof setTimeout> | undefined;
function toast(msg: string) {
  const t = $<HTMLDivElement>("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 2000);
}

// ---------- 지도 ----------
let map: MapView | undefined;
/** 단계 색(Juice): 3분 청록, 10분 노랑, 30분 빨강 */
const RING: Record<3 | 10, { color: string; fillOpacity: number; dash: boolean }> = {
  3: { color: "#83c5b4", fillOpacity: 0.14, dash: false },
  10: { color: "#ffdc4d", fillOpacity: 0.08, dash: true },
};

function drawOverlays() {
  if (!map) return;
  const rings: Ring[] = [];
  const dots: StoreDot[] = [];
  for (const id of ["a", "b"] as PinId[]) {
    const p = pins[id];
    if (!p) continue;
    for (const t of [10, 3] as const) rings.push({ lat: p.lat, lng: p.lng, km: tierRadiusKm(t), ...RING[t] });
    for (const r of p.results ?? []) {
      if (!r.store || r.tier === null || r.tier === 30) continue;
      const b = meta.brands[r.brand];
      if (catFilter !== "all" && b.category !== catFilter) continue;
      dots.push({
        lat: r.store.lat,
        lng: r.store.lng,
        color: BRAND_UI[b.id]?.color ?? "#555555",
        label: b.label,
        name: r.store.name,
        info: `${b.label} · ${fmtWalk(r.walkMin)} · ${fmtDistance(r.km)}`,
      });
    }
  }
  map.setOverlays(rings, dots);
}

// ---------- 핀 ----------
/** 모바일에서 핀이 시트·검색창에 가리지 않게 지도 보이는 칸 가운데로 옮긴다. */
function focusPin(p: Pin, minZoom: number) {
  if (!map) return;
  const c = sheet.covered();
  map.flyTo(p.lat, p.lng, minZoom, sheet.mobile ? Math.round((c.bottom - c.top) / 2) : 0);
}

async function setPin(id: PinId, lat: number, lng: number, title: string, fly = false, mine = false) {
  map?.setPin(id, lat, lng, (la, ln) => setPin(id, la, ln, "옮긴 위치"));
  const pin: Pin = { lat, lng, title, mine };
  pins[id] = pin;
  if (fly && !sheet.mobile) map?.flyTo(lat, lng, 15);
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
  if (sheet.mobile) {
    if (sheet.state === "peek") sheet.set("half");
    if (!(pins.a?.results && pins.b?.results)) focusPin(pin, fly ? 15 : 0);
  }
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
  $("modeIndicator").style.transform = `translateX(${id === "a" ? 0 : 100}%)`;
  if (id === "b" && !pins.b) toast("지도를 눌러 비교할 B 위치를 고르세요");
}

$("pinA").addEventListener("click", () => setActive("a"));
$("pinB").addEventListener("click", () => setActive("b"));
// ---------- 내 위치 ----------
// 위치는 브라우저 안에서만 쓴다(서버 전송·저장 없음, 주소창에 넣지 않음). 처음 한 번 안내 창을 보여 준다.
const LOC_NOTICE = "segwon.locNotice";
const locBtn = $<HTMLButtonElement>("locate");
const locDialog = $<HTMLDivElement>("locDialog");
function locate() {
  if (!navigator.geolocation) return toast("이 브라우저는 위치 기능을 지원하지 않습니다");
  locBtn.classList.add("busy");
  navigator.geolocation.getCurrentPosition(
    (p) => {
      locBtn.classList.remove("busy");
      setPin(active, p.coords.latitude, p.coords.longitude, "내 위치", true, true);
    },
    (err) => {
      locBtn.classList.remove("busy");
      toast(err.code === 1 ? "위치 권한이 꺼져 있습니다. 브라우저 설정에서 허용해 주세요" : "내 위치를 찾지 못했습니다. 잠시 뒤 다시 시도해 주세요");
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
  );
}
function closeLocDialog() {
  locDialog.hidden = true;
  locBtn.focus();
}
locBtn.addEventListener("click", () => {
  let seen = false;
  try {
    seen = !!localStorage.getItem(LOC_NOTICE);
  } catch {
    /* 저장소를 못 쓰면 매번 안내 */
  }
  if (seen) return locate();
  locDialog.hidden = false;
  $("locOk").focus();
});
$("locOk").addEventListener("click", () => {
  locDialog.hidden = true;
  try {
    localStorage.setItem(LOC_NOTICE, "1");
  } catch {
    /* 무시 */
  }
  locate();
});
$("locCancel").addEventListener("click", closeLocDialog);
locDialog.addEventListener("click", (e) => {
  if (e.target === locDialog) closeLocDialog();
});
locDialog.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeLocDialog();
});

// ---------- 결과 화면 ----------
const ICON = {
  pin: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-6-5.33-6-10a6 6 0 1 1 12 0c0 4.67-6 10-6 10z"></path><circle cx="12" cy="11" r="2.5"></circle></svg>`,
  share: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"></path><polyline points="16 6 12 2 8 6"></polyline><line x1="12" y1="2" x2="12" y2="15"></line></svg>`,
  heart: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>`,
  compare: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 3 21 3 21 8"></polyline><line x1="4" y1="20" x2="21" y2="3"></line><polyline points="21 16 21 21 16 21"></polyline><line x1="15" y1="15" x2="21" y2="21"></line></svg>`,
};
const GROUP_ICON: Record<string, string> = {
  편세권: `<path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line>`,
  커세권: `<path d="M18 8h1a4 4 0 0 1 0 8h-1"></path><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"></path>`,
  버세권: `<path d="M4 11h16a1 1 0 0 1 1 1v1a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-1a1 1 0 0 1 1-1z"></path><path d="M5 11a7 7 0 0 1 14 0"></path><path d="M5 15v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2"></path>`,
  치세권: `<circle cx="12" cy="12" r="8"></circle><path d="M9 12h6"></path>`,
  빵세권: `<path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8"></path><path d="M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1"></path>`,
  슈세권: `<circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>`,
  몰세권: `<path d="M3 9l1-5h16l1 5"></path><path d="M4 9v11h16V9"></path><path d="M9 20v-6h6v6"></path>`,
  영세권: `<rect x="2" y="2" width="20" height="20" rx="2.18"></rect><line x1="7" y1="2" x2="7" y2="22"></line><line x1="17" y1="2" x2="17" y2="22"></line><line x1="2" y1="12" x2="22" y2="12"></line>`,
};

function bundle(labels: string[]): string {
  if (!labels.length) return "";
  return `<div class="bundle-row${labels.length > 5 ? " wrap" : ""}" aria-label="묶음 세권">${labels
    .map(
      (g) =>
        `<div class="bundle-badge"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${GROUP_ICON[g] ?? ""}</svg><span>${g}</span></div>`,
    )
    .join("")}</div>`;
}

/** 브랜드 로고(로고가 없으면 브랜드 색 머리글자 배지) */
function logo(id: string): string {
  const u = BRAND_UI[id];
  if (u?.logo) return `<img src="/logos/${id}.png" alt="" loading="lazy" decoding="async" />`;
  return `<span class="mono" style="--c:${u?.color ?? "#999999"};--ink:${u?.monoInk ?? "#ffffff"}">${esc(u?.mono ?? "?")}</span>`;
}

function chips(rs: BrandResult[]): string {
  if (!rs.length) return "";
  const max = 5;
  const items = rs
    .slice(0, max)
    .map((r) => {
      const b = meta.brands[r.brand];
      return `<div class="brand-chip"><span class="chip-logo">${logo(b.id)}</span>${esc(b.label)} <span class="brand-sub">· ${esc(b.name)}</span></div>`;
    })
    .join("");
  const more = rs.length > max ? `<span class="chips-more">+${rs.length - max}</span>` : "";
  return `<div class="chips-scroll" aria-label="세권 브랜드">${items}${more}</div>`;
}

/** 지점을 네이버 지도에서 연다(지점명 검색, 지도 중심은 지점 좌표). */
function naverLink(r: BrandResult): string {
  if (!r.store) return "";
  const c = `${r.store.lng.toFixed(7)},${r.store.lat.toFixed(7)},17,0,0,0,dh`;
  return `https://map.naver.com/p/search/${encodeURIComponent(r.store.name)}?c=${c}`;
}

function countText(r: BrandResult): string {
  if (r.tier === 3 || r.tier === 10) return `10분 안 ${r.within[10]}곳`;
  if (r.tier === 30) return "배달 추정";
  return "권역 외";
}

function row(r: BrandResult): string {
  const b = meta.brands[r.brand];
  const s = r.store;
  const branch = s
    ? `<a href="${naverLink(r)}" target="_blank" rel="noopener">${esc(s.name)}</a>${s.suspect ? ' · <span class="row-warn" title="최근 수집에서 보이지 않았습니다">확인 필요</span>' : ""}`
    : "지점 없음";
  return `<li class="result-row" data-cat="${b.category}">
    <div class="brand-logo-circle">${logo(b.id)}</div>
    <div class="row-main">
      <div class="row-top"><span class="row-segwon">${esc(b.label)}</span><span class="row-brand">${esc(b.name)}</span></div>
      <div class="row-branch">${branch}</div>
    </div>
    <div class="row-right">
      <div class="row-time">${fmtWalk(r.walkMin)} · ${fmtDistance(r.km)}</div>
      <div class="row-count">${countText(r)}</div>
    </div>
  </li>`;
}

function catTabs(): string {
  const cats = ["all", ...Object.keys(CAT_NAMES)];
  return `<div class="cat-tabs" role="tablist" aria-label="업종 분류">${cats
    .map(
      (c) =>
        `<button class="cat-tab${c === catFilter ? " active" : ""}" type="button" data-cat="${c}">${c === "all" ? "전체" : CAT_NAMES[c]}</button>`,
    )
    .join("")}</div>`;
}

function filtered(rs: BrandResult[]): BrandResult[] {
  return rs.filter((r) => catFilter === "all" || meta.brands[r.brand].category === catFilter);
}

const SECTIONS: { tier: 3 | 10 | 30 | null; badge: string; cls: string; title: string }[] = [
  { tier: 3, badge: "도보 3분", cls: "tier-3m", title: "초세권" },
  { tier: 10, badge: "도보 10분", cls: "tier-10m", title: "세권" },
  { tier: 30, badge: "30분", cls: "tier-30m", title: "배달 추정권" },
  { tier: null, badge: "그보다 멀어요", cls: "tier-far", title: "도보 30분 이상" },
];

function section(s: (typeof SECTIONS)[number], items: BrandResult[]): string {
  if (!items.length) return "";
  return `<div class="dist-section">
    <h3 class="dist-header"><span class="dist-badge ${s.cls}">${s.badge}</span><span class="dist-title">${s.title} · ${items.length}</span></h3>
    <ul class="result-list">${items.map(row).join("")}</ul>
  </div>`;
}

function placeRow(title: string): string {
  return `<div class="sheet-top-row">
    <div class="place-name">${ICON.pin}<span>${esc(title)}</span></div>
    <button class="icon-btn" id="shareIcon" type="button" aria-label="결과 공유">${ICON.share}</button>
  </div>`;
}

function renderHello(): string {
  return `<div class="hello">
    <div class="headline-box"><span class="headline-sub">우리 집은</span><span class="headline-main">몇세권</span><span class="headline-sub">?</span></div>
    <p>지도를 누르거나 주소를 검색하세요.<br>브랜드마다 가장 가까운 지점과 걸어서 몇 분인지 알려 드립니다.</p>
    <div class="bundle-row">
      ${SECTIONS.slice(0, 3).map((s) => `<span class="dist-badge ${s.cls}">${s.badge} ${s.title}</span>`).join("")}
    </div>
  </div>`;
}

function renderSingle(p: Pin): string {
  const rs = p.results!;
  const sm = summarize(meta, rs);
  const head = sm.segwon.length
    ? `<div class="headline-box"><span class="headline-sub">이 곳은</span><span class="headline-main">${sm.segwon.length}세권</span><span class="headline-sub">입니다</span></div>`
    : `<div class="headline-box"><span class="headline-sub">걸어서 10분 안에는</span><span class="headline-main">0세권</span></div>`;
  const list = filtered([...rs].sort((a, b) => a.walkMin - b.walkMin));
  return `${placeRow(p.title)}
    ${head}
    ${bundle(sm.groups)}
    ${chips(sm.segwon)}
    <div class="action-row">
      <button class="action-btn" id="share" type="button">${ICON.heart}<span>결과 공유</span></button>
      <button class="action-btn" id="cmp" type="button">${ICON.compare}<span>${pins.b ? "B와 비교 중" : "다른 집과 비교"}</span></button>
    </div>
    ${catTabs()}
    ${SECTIONS.map((s) => section(s, list.filter((r) => (s.tier === null ? r.tier === null && r.store : r.tier === s.tier)))).join("")}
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
    .map((x) => [x, rb[x.brand]] as const)
    .sort((p, q) => Math.min(p[0].walkMin, p[1].walkMin) - Math.min(q[0].walkMin, q[1].walkMin))
    .map(([x, y]) => {
      const bm = meta.brands[x.brand];
      const better = Math.abs(x.walkMin - y.walkMin) < 0.5 ? 0 : x.walkMin < y.walkMin ? 1 : 2;
      if (better === 1) winA++;
      if (better === 2) winB++;
      return `<li class="result-row" data-cat="${bm.category}">
        <div class="brand-logo-circle">${logo(bm.id)}</div>
        <div class="row-main">
          <div class="row-top"><span class="row-segwon">${esc(bm.label)}</span><span class="row-brand">${esc(bm.name)}</span></div>
          <div class="row-branch">${better === 0 ? "비슷해요" : better === 1 ? "A가 더 가까워요" : "B가 더 가까워요"}</div>
        </div>
        <div class="cmp-times">
          <div class="${better === 1 ? "win" : ""}"><div class="row-time">${fmtWalk(x.walkMin)}</div><div class="row-count">A</div></div>
          <div class="${better === 2 ? "win" : ""}"><div class="row-time">${fmtWalk(y.walkMin)}</div><div class="row-count">B</div></div>
        </div>
      </li>`;
    })
    .join("");
  const head = (tag: string, p: Pin, sm: ReturnType<typeof summarize>) => `<div class="cmp-head">
      <div class="place-name"><span class="cmp-tag ${tag}">${tag.toUpperCase()}</span><span>${esc(p.title)}</span></div>
      <b>${sm.segwon.length}세권</b><small>${sm.groups.join(" · ") || "묶음 세권 없음"}</small>
    </div>`;
  return `<div class="sheet-top-row">
      <div class="place-name">${ICON.compare.replace("<svg ", '<svg width="14" height="14" ')}<span>두 곳 비교</span></div>
      <button class="icon-btn" id="shareIcon" type="button" aria-label="비교 공유">${ICON.share}</button>
    </div>
    <div class="headline-box"><span class="headline-sub">A</span><span class="headline-main cmp">${sa.segwon.length}세권</span><span class="headline-sub">vs B</span><span class="headline-main cmp">${sb.segwon.length}세권</span></div>
    <div class="cmp-heads">${head("a", a, sa)}${head("b", b, sb)}</div>
    <p class="cmp-score">더 가까운 브랜드: A ${winA}개 · B ${winB}개</p>
    <div class="action-row">
      <button class="action-btn" id="share" type="button">${ICON.heart}<span>비교 공유</span></button>
      <button class="action-btn" id="clearB" type="button">${ICON.compare}<span>비교 끝내기</span></button>
    </div>
    ${catTabs()}
    <ul class="result-list">${rows}</ul>`;
}

function render() {
  const a = pins.a?.results ? pins.a : undefined;
  const b = pins.b?.results ? pins.b : undefined;
  document.querySelector(".app-shell")?.classList.toggle("is-hello", !a && !b);
  document.body.classList.toggle("has-result", !!(a || b));
  if (a && b) {
    resultEl.innerHTML = renderCompare(a, b);
    if (active !== "b") setActive("b");
  } else if (a || b) resultEl.innerHTML = renderSingle((a ?? b)!);
  else {
    resultEl.innerHTML = renderHello();
    return;
  }
  resultEl.querySelectorAll<HTMLButtonElement>(".cat-tab").forEach((btn) =>
    btn.addEventListener("click", () => {
      catFilter = btn.dataset.cat!;
      render();
      drawOverlays();
    }),
  );
  resultEl.querySelector("#share")?.addEventListener("click", share);
  resultEl.querySelector("#shareIcon")?.addEventListener("click", share);
  resultEl.querySelector("#cmp")?.addEventListener("click", () => setActive("b"));
  resultEl.querySelector("#clearB")?.addEventListener("click", () => {
    map?.removePin("b");
    pins.b = undefined;
    setActive("a");
    syncUrl();
    render();
    drawOverlays();
  });
}

// ---------- 주소·공유 ----------
function fmtPt(p: Pin) {
  return `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;
}

/** includeMine=false면 내 위치 핀은 주소창에 넣지 않는다(공유를 누를 때만 넣는다). */
function syncUrl(includeMine = false) {
  const u = new URL(location.href);
  u.search = "";
  if (pins.a && (!pins.a.mine || includeMine)) {
    u.searchParams.set("a", fmtPt(pins.a));
    if (pins.a.title) u.searchParams.set("an", pins.a.title.slice(0, 40));
  }
  if (pins.b && (!pins.b.mine || includeMine)) {
    u.searchParams.set("b", fmtPt(pins.b));
    if (pins.b.title) u.searchParams.set("bn", pins.b.title.slice(0, 40));
  }
  history.replaceState(null, "", u);
}

async function share() {
  syncUrl(true);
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
  resultEl.querySelector(".action-row")?.after(box);
}

// ---------- 검색 ----------
// 글자를 치면 바로 후보를 보여 주고(0.25초 쉬면), 위·아래 키로 고르고, 빈 칸이면 최근 찾은 곳을 보여 준다.
// 최근 찾은 곳은 이 기기(localStorage)에만 남는다.
interface Hit {
  name: string;
  addr: string;
  lat: number;
  lng: number;
  cat?: string;
}
const sug = $<HTMLUListElement>("suggest");
const qEl = $<HTMLInputElement>("q");
const qClear = $<HTMLButtonElement>("qClear");
const RECENT = "segwon.recent";
let hits: Hit[] = [];
let hl = -1;
let qSeq = 0;
let qTimer: ReturnType<typeof setTimeout> | undefined;

function recent(): Hit[] {
  try {
    const r = JSON.parse(localStorage.getItem(RECENT) || "[]") as Hit[];
    return Array.isArray(r) ? r.slice(0, 5) : [];
  } catch {
    return [];
  }
}
function pushRecent(h: Hit) {
  try {
    const r = [h, ...recent().filter((x) => x.name !== h.name)].slice(0, 5);
    localStorage.setItem(RECENT, JSON.stringify(r.map(({ name, addr, lat, lng, cat }) => ({ name, addr, lat, lng, cat }))));
  } catch {
    /* 저장 못 해도 검색은 된다 */
  }
}
function openSug(html: string) {
  sug.innerHTML = html;
  sug.hidden = false;
  qEl.setAttribute("aria-expanded", "true");
}
function closeSug() {
  sug.hidden = true;
  hl = -1;
  qEl.setAttribute("aria-expanded", "false");
  qEl.removeAttribute("aria-activedescendant");
}
function hilite(name: string, q: string): string {
  const i = q ? name.indexOf(q) : -1;
  if (i < 0) return esc(name);
  return `${esc(name.slice(0, i))}<mark>${esc(name.slice(i, i + q.length))}</mark>${esc(name.slice(i + q.length))}`;
}
function showHits(list: Hit[], q: string, head = "") {
  hits = list;
  hl = -1;
  if (!list.length) {
    openSug(`<li class="muted">'${esc(q)}' 검색 결과가 없습니다. 동네 이름이나 도로명 주소로 찾아보세요</li>`);
    return;
  }
  openSug(
    head +
      list
        .map(
          (h, i) =>
            `<li role="presentation"><button type="button" role="option" id="sug${i}" data-i="${i}"><span class="sug-name">${hilite(h.name, q)}</span><span class="sug-sub">${h.cat ? `<span class="sug-cat">${esc(h.cat)}</span> · ` : ""}${esc(h.addr)}</span></button></li>`,
        )
        .join(""),
  );
}
function showRecent() {
  const r = recent();
  if (!r.length) return closeSug();
  showHits(r, "", `<li class="sug-head" role="presentation"><span>최근 찾은 곳</span><button type="button" id="recentClear">지우기</button></li>`);
}
function markHl() {
  sug.querySelectorAll("button[data-i]").forEach((b, i) => b.classList.toggle("hl", i === hl));
  if (hl >= 0) {
    qEl.setAttribute("aria-activedescendant", `sug${hl}`);
    sug.querySelector(`#sug${hl}`)?.scrollIntoView({ block: "nearest" });
  }
}
function pick(h: Hit) {
  closeSug();
  qEl.value = h.name;
  qClear.hidden = false;
  qEl.blur();
  pushRecent(h);
  setPin(active, h.lat, h.lng, h.name, true);
}
async function runSearch(q: string, auto: boolean) {
  const seq = ++qSeq;
  if (!auto) openSug(`<li class="muted">찾는 중…</li>`);
  try {
    const r = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
    const list = ((await r.json()) as { items: Hit[] }).items ?? [];
    if (seq !== qSeq || document.activeElement !== qEl && auto) return;
    showHits(list, q);
  } catch {
    if (seq === qSeq) openSug(`<li class="muted">검색에 실패했습니다</li>`);
  }
}
qEl.addEventListener("input", () => {
  const q = qEl.value.trim();
  qClear.hidden = !qEl.value;
  clearTimeout(qTimer);
  qSeq++;
  if (q.length < 2) return q ? closeSug() : showRecent();
  qTimer = setTimeout(() => runSearch(q, true), 250);
});
qEl.addEventListener("focus", () => {
  if (sheet.mobile) sheet.set("peek");
  const q = qEl.value.trim();
  if (!q) showRecent();
  else if (hits.length) showHits(hits, q);
});
qEl.addEventListener("keydown", (e) => {
  const n = sug.hidden ? 0 : sug.querySelectorAll("button[data-i]").length;
  if (e.key === "ArrowDown" && n) {
    e.preventDefault();
    hl = (hl + 1) % n;
    markHl();
  } else if (e.key === "ArrowUp" && n) {
    e.preventDefault();
    hl = (hl - 1 + n) % n;
    markHl();
  } else if (e.key === "Escape") {
    closeSug();
    qEl.blur();
  } else if (e.key === "Enter" && hl >= 0 && hits[hl]) {
    e.preventDefault();
    pick(hits[hl]);
  }
});
$("search").addEventListener("submit", (e) => {
  e.preventDefault();
  const q = qEl.value.trim();
  if (!q) return;
  clearTimeout(qTimer);
  runSearch(q, false);
});
qClear.addEventListener("click", () => {
  qEl.value = "";
  qClear.hidden = true;
  hits = [];
  qEl.focus();
  showRecent();
});
sug.addEventListener("mousedown", (e) => e.preventDefault()); // 후보를 누르는 동안 입력칸 초점 유지
sug.addEventListener("click", (e) => {
  const t = e.target as HTMLElement;
  if (t.closest("#recentClear")) {
    try {
      localStorage.removeItem(RECENT);
    } catch {
      /* 무시 */
    }
    return closeSug();
  }
  const btn = t.closest<HTMLButtonElement>("button[data-i]");
  if (btn) pick(hits[Number(btn.dataset.i)]);
});
document.addEventListener("click", (e) => {
  if (!(e.target as HTMLElement).closest(".search-wrap")) closeSug();
});

// ---------- 시작 ----------
function parsePt(v: string | null): [number, number] | null {
  if (!v) return null;
  const [la, ln] = v.split(",").map(Number);
  return Number.isFinite(la) && Number.isFinite(ln) ? [la, ln] : null;
}

$("zoomIn").addEventListener("click", () => map?.zoomBy(1));
$("zoomOut").addEventListener("click", () => map?.zoomBy(-1));
render();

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
  $("headerMeta").textContent = `${n}개 브랜드 · ${total.toLocaleString("ko-KR")}개 지점`;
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

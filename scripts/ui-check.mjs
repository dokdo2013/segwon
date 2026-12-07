// 운영 화면 확인: 실제 브라우저(헤드리스 Chromium)로 지도 탭·주소 검색·두 곳 비교·공유 링크 다시 열기를 하고
// 화면에 나온 글을 docs/UI-CHECK.md 에 그대로 남긴다.
// 사용: npm i --no-save playwright-core && CHROME=<chromium 경로> node scripts/ui-check.mjs [https://segwon.kr] [출력.md]
import { writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const BASE = process.argv[2] || "https://segwon.kr";
const OUT = process.argv[3] || "docs/UI-CHECK.md";
const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const log = [];
const fails = [];
const say = (s = "") => log.push(s);
const expect = (cond, what) => {
  if (!cond) fails.push(what);
  say(`- ${cond ? "통과" : "실패"}: ${what}`);
};

async function resultBlock(page) {
  return page.evaluate(() => {
    const el = document.querySelector("#result");
    const rows = [...el.querySelectorAll(".result-list li")].slice(0, 5).map((r) => r.innerText.replace(/\s*\n\s*/g, " · "));
    const head = el.innerText.split("\n").filter(Boolean).slice(0, 4);
    const foot = document.querySelector("#dataDate")?.closest("footer, .foot, p")?.innerText ?? document.querySelector("#dataDate")?.innerText;
    const secs = [...el.querySelectorAll("h3")].map((h) => h.innerText.replace(/\s+/g, " "));
    const lastRow = [...el.querySelectorAll(".result-list li")].slice(-1).map((r) => r.innerText.replace(/\s*\n\s*/g, " · "))[0];
    return { head, rows, secs, lastRow, text: el.innerText, foot };
  });
}

const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const now = new Date().toLocaleString("sv-SE", { timeZone: "Asia/Seoul" }).slice(0, 16);
say("# 운영 화면 확인");
say("");
const ver = await fetch(`${BASE}/version.json`, { cache: "no-store" }).then((r) => r.json()).catch(() => ({}));
say(`- 시각: ${now} KST · 대상: ${BASE} · 모바일 화면 390×844(터치) · 헤드리스 Chromium`);
say(`- 운영 배포: commit \`${ver.commit}\` · 데이터 commit \`${ver.data_commit}\` · 데이터 기준일 ${ver.data_date} (${BASE}/version.json)`);
say(`- 다시 돌리기: \`npm i --no-save playwright-core && CHROME=<chromium> node scripts/ui-check.mjs\``);
say("");

// 1) 지도 탭
await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForFunction(() => document.body.dataset.map, null, { timeout: 20000 });
await page.waitForTimeout(1500);
const mapKind = await page.evaluate(() => document.body.dataset.map);
say(`- 지도 엔진: ${mapKind === "naver" ? "네이버 지도(NCP Maps JS v3)" : "OSM 대체 지도(MapLibre)"} (\`body[data-map=${mapKind}]\`)`);
if (process.env.EXPECT_MAP) expect(mapKind === process.env.EXPECT_MAP, `지도 엔진이 ${process.env.EXPECT_MAP}`);
const pt = await page.evaluate(() => {
  for (let y = 120; y < innerHeight; y += 30)
    for (let x = 20; x < innerWidth; x += 30) {
      const e = document.elementFromPoint(x, y);
      if (e && e.closest("#map") && !e.closest(".pin, .sdot, a, button")) return [x, y];
    }
  return null;
});
let t0 = Date.now();
await page.touchscreen.tap(pt[0], pt[1]);
await page.waitForSelector("#share", { timeout: 20000 });
let ms = Date.now() - t0;
let r = await resultBlock(page);
say("## 1. 지도 탭");
say("");
say(`- 탭 좌표(화면) ${pt.join(",")} → 결과까지 ${ms}ms · 주소창: \`${decodeURIComponent(page.url())}\``);
say(`- 머리글: ${r.head.join(" / ")}`);
say("- 가까운 순 앞 5개(브랜드 · 지점명 · 도보 · 거리):");
for (const row of r.rows) say(`  - ${row}`);
say(`- 구간(지점 수): ${r.secs.join(" / ")}`);
say(`- 가장 먼 줄: ${r.lastRow}`);
say(`- 화면 아래: ${r.foot}`);
expect(/이 곳은\s*\d+세권/.test(r.text), "'이 곳은 N세권' 표시");
expect(/\d+(m|km)/.test(r.text) && /\d+분|1분 이내/.test(r.text), "지점 거리와 도보 시간 표시");
expect(r.secs.some((s) => s.includes("10분")) && r.secs.some((s) => s.includes("30분")), "단계별 구간(3분 초세권·10분 세권·30분) 표시");
expect(r.secs.some((s) => s.includes("배달 추정")), "30분 구간을 '배달 추정권'으로 표기");
expect(/데이터 기준 \d{4}-\d{2}-\d{2}/.test(r.foot || ""), "데이터 기준일 표시");
say("");

// 2) 주소 검색
await page.fill("#q", "울릉군청");
await page.press("#q", "Enter");
await page.waitForSelector("#suggest button[data-i]", { timeout: 15000 });
const sug = (await page.locator("#suggest button[data-i]").first().innerText()).replace(/\n/g, " / ");
t0 = Date.now();
await page.locator("#suggest button[data-i]").first().click();
await page.waitForFunction(() => document.querySelector("#result")?.innerText.includes("울릉군청"), null, { timeout: 20000 });
ms = Date.now() - t0;
r = await resultBlock(page);
say("## 2. 주소 검색 (울릉군청)");
say("");
say(`- 첫 후보: ${sug} → 결과까지 ${ms}ms · 주소창: \`${decodeURIComponent(page.url())}\``);
say(`- 머리글: ${r.head.join(" / ")}`);
for (const row of r.rows) say(`  - ${row}`);
expect(r.text.includes("울릉군청") && /이 곳은\s*\d+세권/.test(r.text), "검색한 곳의 세권 결과");
say("");

// 3) 두 곳 비교 + 공유 링크 다시 열기
const cmpUrl = `${BASE}/?a=37.4979,127.0276&an=강남역&b=35.1796,129.0756&bn=부산시청`;
await page.goto(cmpUrl, { waitUntil: "networkidle" });
await page.waitForSelector("#share", { timeout: 20000 });
r = await resultBlock(page);
say("## 3. 두 곳 비교 (강남역 vs 부산시청)");
say("");
say(`- 머리글: ${r.head.join(" / ")}`);
const cmpLine = r.text.split("\n").find((l) => l.includes("더 가까운")) || "";
say(`- ${cmpLine}`);
expect(/A\s*\d+세권\s*vs\s*B\s*\d+세권/.test(r.text), "A·B 세권 수 비교");
await page.click("#share");
await page.waitForSelector(".sharebox", { timeout: 5000 });
const shareText = await page.locator(".share-text").innerText();
const shareUrl = await page.locator("#shareUrl").inputValue();
say("- 공유 상자 글:");
for (const l of shareText.split("\n")) say(`  - ${l}`);
say(`- 공유 링크: \`${decodeURIComponent(shareUrl)}\``);
const page2 = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await page2.goto(shareUrl, { waitUntil: "networkidle" });
await page2.waitForSelector("#share", { timeout: 20000 });
const again = await resultBlock(page2);
say(`- 새 창에서 공유 링크 다시 열기: ${again.head.join(" / ")}`);
expect(again.head.join(" ") === r.head.join(" "), "공유 링크를 새 창에서 열면 같은 비교 결과");
say("");
// 로고: 결과 줄마다 로고 이미지(또는 머리글자 배지)가 있고 깨진 이미지가 없다
const logoStat = await page.evaluate(() => {
  const rows = [...document.querySelectorAll(".result-list li")];
  const imgs = [...document.querySelectorAll(".brand-logo-circle img, .chip-logo img")];
  return { rows: rows.length, withLogo: rows.filter((r) => r.querySelector(".brand-logo-circle img, .brand-logo-circle .mono")).length,
    imgs: imgs.length, broken: imgs.filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.getAttribute("src")) };
});
say("## 4. 로고");
say("");
say(`- 결과 줄 ${logoStat.rows}개 중 로고(또는 머리글자 배지) ${logoStat.withLogo}개 · 로고 이미지 ${logoStat.imgs}개 · 깨진 이미지 ${logoStat.broken.length}개`);
expect(logoStat.rows > 0 && logoStat.withLogo === logoStat.rows, "결과 줄마다 로고 표시");
expect(logoStat.broken.length === 0, "깨진 로고 이미지 없음");
say("");
// 5) 화면 크기별 배치: 모바일(390)·태블릿(820)·PC(1440)
say("## 5. 화면 크기별 배치");
say("");
for (const [name, w, h, mobile] of [["모바일", 390, 844, true], ["태블릿", 820, 1180, false], ["PC", 1440, 900, false]]) {
  const pg = await browser.newPage({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile });
  pg.on("pageerror", (e) => errors.push(String(e)));
  await pg.goto(BASE, { waitUntil: "networkidle" });
  await pg.waitForFunction(() => document.body.dataset.map, null, { timeout: 20000 });
  const box = (sel) => pg.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; }, sel);
  const sheet0 = await box("#sheet");
  const map0 = await box("#map");
  await pg.goto(`${BASE}/?a=37.4979,127.0276&an=강남역`, { waitUntil: "networkidle" });
  await pg.waitForSelector("#share", { timeout: 20000 });
  await pg.waitForTimeout(600);
  const sheet1 = await box("#sheet");
  const map1 = await box("#map");
  say(`- ${name} ${w}×${h}: 지도 ${map1.w}×${map1.h} · 결과 칸 처음 ${sheet0.x},${sheet0.y} ${sheet0.w}×${sheet0.h} → 결과 뒤 ${sheet1.x},${sheet1.y} ${sheet1.w}×${sheet1.h}`);
  if (mobile) {
    expect(map0.w === w && map0.h >= h - 2, `${name}: 지도가 화면 전체`);
    expect(sheet0.h < h * 0.3, `${name}: 처음에는 결과 시트를 낮게(지도 위주)`);
    expect(sheet1.h > sheet0.h && sheet1.h <= h * 0.6, `${name}: 위치를 고르면 시트가 반쯤 올라옴`);
  } else {
    expect(sheet1.x >= w / 2 && sheet1.y < 120 && sheet1.h > h * 0.7, `${name}: 결과가 오른쪽 패널`);
    expect(map1.w >= w * 0.5 && map1.w + sheet1.w <= w + 1, `${name}: 지도가 왼쪽을 넓게 차지`);
  }
  await pg.screenshot({ path: OUT.replace(/\.md$/, `-${w}.png`) }).catch(() => {});
  await pg.close();
}
say("");

// 6) 내 위치: 안내 창 → 허용 → 결과. 좌표를 주소창·서버 API로 보내지 않는다
say("## 6. 내 위치");
say("");
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, geolocation: { latitude: 37.55456, longitude: 126.97071 }, permissions: ["geolocation"] });
  const pg = await ctx.newPage();
  pg.on("pageerror", (e) => errors.push(String(e)));
  await pg.goto(BASE, { waitUntil: "networkidle" });
  await pg.waitForFunction(() => document.body.dataset.map, null, { timeout: 20000 });
  const sent = [];
  pg.on("request", (rq) => { const u = rq.url(); if (u.includes("37.554") || u.includes("126.970") || (u.startsWith(BASE) && u.includes("/api/"))) sent.push(u); });
  await pg.click("#locate");
  const dlg = await pg.locator("#locDialog").isVisible();
  expect(dlg, "처음 누르면 위치 이용 안내 창");
  await pg.click("#locOk");
  await pg.waitForFunction(() => document.querySelector("#result")?.innerText.includes("내 위치"), null, { timeout: 20000 });
  await pg.waitForTimeout(800);
  const t = await pg.evaluate(() => document.querySelector("#result").innerText.split("\n").filter(Boolean).slice(0, 4).join(" / "));
  say(`- 결과 머리글: ${t} · 주소창: \`${decodeURIComponent(pg.url())}\``);
  const mineToSegwon = sent.filter((u) => u.startsWith(BASE));
  say(`- 위치 뒤 몇세권 서버로 간 요청 중 좌표·API 포함: ${mineToSegwon.length}건`);
  expect(/이 곳은[\s/]*\d+세권/.test(t), "내 위치 세권 결과");
  expect(!pg.url().includes("a="), "내 위치 좌표를 주소창에 넣지 않음");
  expect(mineToSegwon.length === 0, "내 위치 좌표를 몇세권 서버로 보내지 않음");
  await ctx.close();
}
say("");

// 7) 정책 페이지
say("## 7. 약관·개인정보처리방침·위치정보 안내");
say("");
for (const pth of ["/terms.html", "/privacy.html", "/location.html"]) {
  const r2 = await fetch(BASE + pth);
  const body = await r2.text();
  const title = (body.match(/<h1>([^<]+)<\/h1>/) || [])[1];
  say(`- ${pth}: HTTP ${r2.status} · ${title}`);
  expect(r2.status === 200 && !!title, `${pth} 공개`);
}
const home = await page.evaluate(() => [...document.querySelectorAll(".legal-links a")].map((a) => a.getAttribute("href")));
expect(["/terms.html", "/privacy.html", "/location.html"].every((h) => home.includes(h)), "첫 화면에서 세 문서로 연결");
say("");
say("## 판정");
say("");
say(`- 페이지 오류 ${errors.length}건${errors.length ? ": " + errors.slice(0, 3).join(" ; ") : ""}`);
say(`- 실패 ${fails.length}건${fails.length ? ": " + fails.join(", ") : ""}`);
await page.screenshot({ path: OUT.replace(/\.md$/, ".png") }).catch(() => {});
await browser.close();
writeFileSync(OUT, log.join("\n") + "\n");
console.log(log.join("\n"));
process.exit(fails.length || errors.length ? 1 : 0);

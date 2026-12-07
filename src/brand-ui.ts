// 브랜드 로고·색(pipeline: public/logos/<id>.png). 로고가 없으면 머리글자 배지.
export interface BrandUi { logo: boolean; color: string; mono?: string; monoInk?: string }
export const BRAND_UI: Record<string, BrandUi> = {
 "cu": {
  "logo": true,
  "color": "#6c24cc"
 },
 "gs25": {
  "logo": true,
  "color": "#0c6cb4"
 },
 "seven": {
  "logo": true,
  "color": "#e40c24"
 },
 "emart24": {
  "logo": true,
  "color": "#fccc0c"
 },
 "starbucks": {
  "logo": true,
  "color": "#0c6c54"
 },
 "twosome": {
  "logo": true,
  "color": "#e42424"
 },
 "ediya": {
  "logo": true,
  "color": "#243c84"
 },
 "mega": {
  "logo": true,
  "color": "#fce40c"
 },
 "compose": {
  "logo": true,
  "color": "#fccc24"
 },
 "paik": {
  "logo": true,
  "color": "#fccc0c"
 },
 "hollys": {
  "logo": true,
  "color": "#e40c24"
 },
 "paulbassett": {
  "logo": true,
  "color": "#e40c54"
 },
 "coffeebean": {
  "logo": true,
  "color": "#54246c"
 },
 "pascucci": {
  "logo": true,
  "color": "#e40c24"
 },
 "angelinus": {
  "logo": false,
  "color": "#6b4a3a",
  "mono": "엔",
  "monoInk": "#fff"
 },
 "theventi": {
  "logo": true,
  "color": "#e4e4e4"
 },
 "mammoth": {
  "logo": true,
  "color": "#3c2424"
 },
 "gongcha": {
  "logo": true,
  "color": "#cc0c3c"
 },
 "mcdonalds": {
  "logo": true,
  "color": "#fcb40c"
 },
 "burgerking": {
  "logo": true,
  "color": "#fc843c"
 },
 "lotteria": {
  "logo": true,
  "color": "#fc849c"
 },
 "momstouch": {
  "logo": true,
  "color": "#fcb40c"
 },
 "kfc": {
  "logo": true,
  "color": "#fc0c24"
 },
 "nobrandburger": {
  "logo": true,
  "color": "#fce424"
 },
 "frank": {
  "logo": true,
  "color": "#84cc3c"
 },
 "subway": {
  "logo": true,
  "color": "#0c843c"
 },
 "dominos": {
  "logo": true,
  "color": "#fc0c0c"
 },
 "pizzahut": {
  "logo": true,
  "color": "#fc0c0c"
 },
 "papajohns": {
  "logo": true,
  "color": "#b4cccc"
 },
 "bbq": {
  "logo": true,
  "color": "#e4243c"
 },
 "bhc": {
  "logo": true,
  "color": "#3c240c"
 },
 "kyochon": {
  "logo": true,
  "color": "#fcb40c"
 },
 "goobne": {
  "logo": true,
  "color": "#e43c3c"
 },
 "puradak": {
  "logo": true,
  "color": "#543c24"
 },
 "parisbaguette": {
  "logo": true,
  "color": "#0c246c"
 },
 "touslesjours": {
  "logo": true,
  "color": "#0c543c"
 },
 "baskin": {
  "logo": true,
  "color": "#fc6cb4"
 },
 "dunkin": {
  "logo": true,
  "color": "#e46c0c"
 },
 "sulbing": {
  "logo": true,
  "color": "#843c3c"
 },
 "kimbapheaven": {
  "logo": false,
  "color": "#e60012",
  "mono": "김",
  "monoInk": "#fff"
 },
 "bonjuk": {
  "logo": true,
  "color": "#840c0c"
 },
 "hongkong": {
  "logo": false,
  "color": "#d71920",
  "mono": "홍",
  "monoInk": "#fff"
 },
 "daiso": {
  "logo": true,
  "color": "#e40c0c"
 },
 "oliveyoung": {
  "logo": true,
  "color": "#84e424"
 },
 "artbox": {
  "logo": false,
  "color": "#e4002b",
  "mono": "A",
  "monoInk": "#fff"
 },
 "abcmart": {
  "logo": true,
  "color": "#fce40c"
 },
 "muji": {
  "logo": true,
  "color": "#840c0c"
 },
 "emart": {
  "logo": true,
  "color": "#fcb40c"
 },
 "homeplus": {
  "logo": true,
  "color": "#fc9c9c"
 },
 "lottemart": {
  "logo": true,
  "color": "#fccccc"
 },
 "costco": {
  "logo": true,
  "color": "#e40c24"
 },
 "traders": {
  "logo": false,
  "color": "#1c3f94",
  "mono": "T",
  "monoInk": "#fff"
 },
 "ikea": {
  "logo": true,
  "color": "#fce40c"
 },
 "nobrand": {
  "logo": false,
  "color": "#ffd400",
  "mono": "N",
  "monoInk": "#080808"
 },
 "emarteveryday": {
  "logo": false,
  "color": "#ffb81c",
  "mono": "e",
  "monoInk": "#080808"
 },
 "lottesuper": {
  "logo": true,
  "color": "#e40c0c"
 },
 "gsfresh": {
  "logo": false,
  "color": "#00a0e2",
  "mono": "GS",
  "monoInk": "#fff"
 },
 "homeplusexp": {
  "logo": true,
  "color": "#fc9c9c"
 },
 "hanaro": {
  "logo": true,
  "color": "#b4e4cc"
 },
 "cgv": {
  "logo": true,
  "color": "#fc9c9c"
 },
 "megabox": {
  "logo": true,
  "color": "#6c0ccc"
 },
 "lottecinema": {
  "logo": true,
  "color": "#fc2424"
 }
};

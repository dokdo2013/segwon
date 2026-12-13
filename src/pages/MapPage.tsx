import * as React from "react";
import {
  AppShell,
  BottomSheet,
  Button,
  Icon,
  IconButton,
  SegmentedControl,
  useToast,
  type BottomSheetSnapPoint,
} from "@dokdo2013/hana-ui-react";
import { SegwonData } from "../data";
import { BRAND_UI } from "../brand-ui";
import { fmtDistance, fmtWalk, summarize, tierRadiusKm, type Meta, type Store } from "../geo";
import { hexVertices } from "../hex";
import { createMap, readCssToken, type HexOverlay, type MapView, type PinId, type Ring, type StoreDot } from "../mapview";
import { fmtTopPercent, RankingStore } from "../ranking";
import type { Pin, SearchHit } from "../constants";
import { useRouter } from "../router";
import { PlaceSearch } from "../components/PlaceSearch";
import { MapStage } from "../components/MapStage";
import { ResultPanel } from "../components/ResultPanel";
import { ShareDialog } from "../components/ShareDialog";
import { LocationConsentDialog } from "../components/LocationConsentDialog";

const LOC_NOTICE_KEY = "segwon.locNotice";
const SNAP_PEEK: BottomSheetSnapPoint = "196px";
const SNAP_HALF: BottomSheetSnapPoint = 0.52;
const SNAP_FULL: BottomSheetSnapPoint = 0.88;
const MOBILE_SNAPS: BottomSheetSnapPoint[] = [SNAP_PEEK, SNAP_HALF, SNAP_FULL];

function useIsMobile() {
  const [mobile, setMobile] = React.useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(max-width: 767.98px)").matches : false,
  );
  React.useEffect(() => {
    const mq = window.matchMedia("(max-width: 767.98px)");
    const onChange = () => setMobile(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return mobile;
}

function parsePt(v: string | null): [number, number] | null {
  if (!v) return null;
  const [la, ln] = v.split(",").map(Number);
  return Number.isFinite(la) && Number.isFinite(ln) ? [la, ln] : null;
}

function parseHex(v: string | null): [number, number] | null {
  if (!v) return null;
  const [q, r] = v.split(",").map(Number);
  return Number.isInteger(q) && Number.isInteger(r) ? [q, r] : null;
}

function fmtPt(p: Pin) {
  return `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;
}

export function MapPage() {
  const { navigate } = useRouter();
  const toast = useToast();
  const isMobile = useIsMobile();

  const [meta, setMeta] = React.useState<Meta | null>(null);
  const [pins, setPins] = React.useState<Partial<Record<PinId, Pin>>>({});
  const [active, setActive] = React.useState<PinId>("a");
  const [category, setCategory] = React.useState("all");
  const [selectedBrand, setSelectedBrand] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [locating, setLocating] = React.useState(false);
  const [locDialogOpen, setLocDialogOpen] = React.useState(false);
  const [shareOpen, setShareOpen] = React.useState(false);
  const [shareInfo, setShareInfo] = React.useState({ text: "", url: "" });
  const [snap, setSnap] = React.useState<BottomSheetSnapPoint>(SNAP_PEEK);
  const [mobileHeaderH, setMobileHeaderH] = React.useState(116);

  const mobileTopRef = React.useRef<HTMLDivElement>(null);
  const mapRef = React.useRef<MapView | null>(null);
  const dataRef = React.useRef<SegwonData | null>(null);
  const rankRef = React.useRef<RankingStore | null>(null);
  const activeRef = React.useRef<PinId>("a");
  const pinsRef = React.useRef<Partial<Record<PinId, Pin>>>({});
  const isMobileRef = React.useRef(isMobile);

  activeRef.current = active;
  pinsRef.current = pins;
  isMobileRef.current = isMobile;

  React.useEffect(() => {
    document.title = "몇세권";
  }, []);

  React.useEffect(() => {
    if (!isMobile || !mobileTopRef.current) return;
    const el = mobileTopRef.current;
    const ro = new ResizeObserver(() => setMobileHeaderH(Math.round(el.getBoundingClientRect().height)));
    ro.observe(el);
    setMobileHeaderH(Math.round(el.getBoundingClientRect().height));
    return () => ro.disconnect();
  }, [isMobile]);

  const syncUrl = React.useCallback((nextPins: Partial<Record<PinId, Pin>>, includeMine = false) => {
    const u = new URL(window.location.href);
    u.search = "";
    if (nextPins.a && (!nextPins.a.mine || includeMine)) {
      u.searchParams.set("a", fmtPt(nextPins.a));
      if (nextPins.a.title) u.searchParams.set("an", nextPins.a.title.slice(0, 40));
      if (nextPins.a.spotHex) u.searchParams.set("hex", `${nextPins.a.spotHex[0]},${nextPins.a.spotHex[1]}`);
    }
    if (nextPins.b && (!nextPins.b.mine || includeMine)) {
      u.searchParams.set("b", fmtPt(nextPins.b));
      if (nextPins.b.title) u.searchParams.set("bn", nextPins.b.title.slice(0, 40));
    }
    window.history.replaceState(null, "", u);
  }, []);

  const drawOverlays = React.useCallback(
    (curPins: Partial<Record<PinId, Pin>>, curMeta: Meta | null, curCat: string) => {
      const m = mapRef.current;
      if (!m || !curMeta) return;
      const color3 = readCssToken("--color-success", "currentColor");
      const color10 = readCssToken("--color-accent", "currentColor");
      const colorHex = readCssToken("--color-violet", "currentColor");
      const fallbackDot = readCssToken("--color-text-secondary", "currentColor");
      const rings: Ring[] = [];
      const hexes: HexOverlay[] = [];
      const dots: StoreDot[] = [];

      for (const id of ["a", "b"] as PinId[]) {
        const p = curPins[id];
        if (!p) continue;
        if (p.spotHex) {
          hexes.push({ vertices: hexVertices(p.spotHex[0], p.spotHex[1]), color: colorHex, fillOpacity: 0.08 });
        }
        rings.push({ lat: p.lat, lng: p.lng, km: tierRadiusKm(10), color: color10, fillOpacity: 0.1, dash: true });
        rings.push({ lat: p.lat, lng: p.lng, km: tierRadiusKm(3), color: color3, fillOpacity: 0.14, dash: false });
        for (const r of p.results ?? []) {
          if (!r.store || r.tier === null || r.tier === 30) continue;
          const b = curMeta.brands[r.brand];
          if (curCat !== "all" && b.category !== curCat) continue;
          dots.push({
            lat: r.store.lat,
            lng: r.store.lng,
            color: BRAND_UI[b.id]?.color ?? fallbackDot,
            label: b.label,
            name: r.store.name,
            info: `${b.label} ${fmtWalk(r.walkMin)} ${fmtDistance(r.km)}`,
          });
        }
      }
      m.setOverlays(rings, dots, hexes);
    },
    [],
  );

  React.useEffect(() => {
    drawOverlays(pins, meta, category);
  }, [pins, meta, category, drawOverlays]);

  const reverseName = React.useCallback(async (id: PinId, pin: Pin) => {
    try {
      const res = await fetch(`/api/reverse?lat=${pin.lat}&lng=${pin.lng}`);
      if (!res.ok) return;
      const json = (await res.json()) as { name?: string };
      if (!json.name) return;
      setPins((prev) => {
        if (prev[id] !== pin) return prev;
        const updated = { ...prev, [id]: { ...pin, title: json.name! } };
        syncUrl(updated);
        return updated;
      });
    } catch {
      /* 역지오코딩 실패 시 기본 라벨 유지 */
    }
  }, [syncUrl]);

  const setPin = React.useCallback(
    async (
      id: PinId,
      lat: number,
      lng: number,
      title: string,
      fly = false,
      mine = false,
      spotHex: [number, number] | null = null,
    ) => {
      const d = dataRef.current;
      if (!d) return;
      const pin: Pin = { lat, lng, title, mine, spotHex };
      mapRef.current?.setPin(id, lat, lng, (la, ln) => {
        void setPin(id, la, ln, "옮긴 위치");
      });
      setPins((prev) => ({ ...prev, [id]: pin }));
      setSelectedBrand(null);
      setError(null);
      setLoading(true);
      if (fly) {
        const offset = isMobileRef.current ? Math.round(window.innerHeight * 0.2) : 0;
        mapRef.current?.flyTo(lat, lng, 15, offset);
      }

      try {
        pin.results = await d.query(lat, lng);
      } catch (e) {
        mapRef.current?.removePin(id);
        setPins((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
        setLoading(false);
        setError(e instanceof RangeError ? e.message : "잠시 뒤 다시 시도해 주세요");
        return;
      }

      setLoading(false);
      setPins((prev) => {
        if (prev[id] !== pin) return prev;
        const next = { ...prev, [id]: pin };
        syncUrl(next);
        return next;
      });
      if (isMobileRef.current) {
        setSnap((cur) => (cur === SNAP_PEEK ? SNAP_HALF : cur));
      }
      if (title === "고른 위치" || title === "옮긴 위치") {
        void reverseName(id, pin);
      }

      const rkStore = rankRef.current;
      if (rkStore && pin.results) {
        const segCount = summarize(d.meta, pin.results).segwon.length;
        void rkStore.lookupLocation(lat, lng, segCount).then((info) => {
          if (!info) return;
          setPins((prev) => {
            const cur = prev[id];
            if (!cur || cur.lat !== pin.lat || cur.lng !== pin.lng) return prev;
            const fallbackTitle =
              (cur.title === "고른 위치" || cur.title === "옮긴 위치") && info.dong ? info.dong.nm : cur.title;
            return { ...prev, [id]: { ...cur, title: fallbackTitle, rankInfo: info } };
          });
        });
      }
    },
    [reverseName, syncUrl],
  );

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      const mapPromise = createMap("map")
        .then((m) => {
          if (cancelled) return;
          mapRef.current = m;
          m.onClick((lat, lng) => {
            if (dataRef.current) void setPin(activeRef.current, lat, lng, "고른 위치");
          });
        })
        .catch(() => {
          if (!cancelled) toast.warning("지도 불러오기 실패");
        });

      try {
        const d = await SegwonData.load((p) => fetch(p));
        if (cancelled) return;
        dataRef.current = d;
        rankRef.current = new RankingStore((p) => fetch(p));
        setMeta(d.meta);
      } catch {
        if (!cancelled) setError("데이터 불러오기 실패");
        return;
      }

      await mapPromise;
      if (cancelled) return;
      const q = new URLSearchParams(window.location.search);
      const a = parsePt(q.get("a"));
      const b = parsePt(q.get("b"));
      const hex = parseHex(q.get("hex"));
      if (a) await setPin("a", a[0], a[1], q.get("an") || "공유 위치", !b, false, hex);
      if (b) {
        await setPin("b", b[0], b[1], q.get("bn") || "비교 위치");
        setActive("b");
        if (a) mapRef.current?.fitBounds(a, b);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [setPin, toast]);

  const handleModeChange = React.useCallback(
    (next: string) => {
      const id = next as PinId;
      setActive(id);
      if (id === "b" && !pinsRef.current.b) {
        toast.info("지도에서 B 위치 선택");
      }
    },
    [toast],
  );

  const runGeolocation = React.useCallback(() => {
    if (!navigator.geolocation) {
      toast.warning("위치 기능 미지원");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        void setPin(activeRef.current, pos.coords.latitude, pos.coords.longitude, "내 위치", true, true);
      },
      (err) => {
        setLocating(false);
        toast.warning(err.code === 1 ? "위치 권한 꺼짐" : "내 위치 확인 실패");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }, [setPin, toast]);

  const handleLocateClick = React.useCallback(() => {
    let seen = false;
    try {
      seen = Boolean(localStorage.getItem(LOC_NOTICE_KEY));
    } catch {
      seen = false;
    }
    if (seen) runGeolocation();
    else setLocDialogOpen(true);
  }, [runGeolocation]);

  const handleConfirmLocation = React.useCallback(() => {
    setLocDialogOpen(false);
    try {
      localStorage.setItem(LOC_NOTICE_KEY, "1");
    } catch {
      /* 무시 */
    }
    runGeolocation();
  }, [runGeolocation]);

  const handleSelectSearch = React.useCallback(
    (hit: SearchHit) => {
      void setPin(activeRef.current, hit.lat, hit.lng, hit.name, true);
    },
    [setPin],
  );

  const handleSelectStore = React.useCallback((brandId: string, store: Store) => {
    setSelectedBrand(brandId);
    const offset = isMobileRef.current ? Math.round(window.innerHeight * 0.22) : 0;
    mapRef.current?.flyTo(store.lat, store.lng, 16, offset);
  }, []);

  const handleShare = React.useCallback(() => {
    if (!meta) return;
    syncUrl(pinsRef.current, true);
    const parts: string[] = [];
    const a = pinsRef.current.a;
    const b = pinsRef.current.b;
    if (a?.results) {
      const s = summarize(meta, a.results);
      const top = s.segwon.slice(0, 6).map((r) => meta.brands[r.brand].label).join(", ");
      const rk = a.rankInfo?.spotTopPct != null ? ` · 전국 ${fmtTopPercent(a.rankInfo.spotTopPct)}` : "";
      const drk = a.rankInfo?.dong ? ` (${a.rankInfo.dong.dong} 전국 ${a.rankInfo.dong.rank}위)` : "";
      parts.push(`${b ? "A " : ""}${a.title}: ${s.segwon.length}세권${rk}${drk}${top ? ` [${top}]` : ""}`);
    }
    if (b?.results) {
      const s = summarize(meta, b.results);
      const top = s.segwon.slice(0, 6).map((r) => meta.brands[r.brand].label).join(", ");
      const rk = b.rankInfo?.spotTopPct != null ? ` · 전국 ${fmtTopPercent(b.rankInfo.spotTopPct)}` : "";
      parts.push(`B ${b.title}: ${s.segwon.length}세권${rk}${top ? ` [${top}]` : ""}`);
    }
    setShareInfo({
      text: `몇세권\n${parts.join("\n")}`,
      url: window.location.href,
    });
    setShareOpen(true);
  }, [meta, syncUrl]);

  const handleClearCompare = React.useCallback(() => {
    mapRef.current?.removePin("b");
    setPins((prev) => {
      const next = { ...prev };
      delete next.b;
      syncUrl(next);
      return next;
    });
    setActive("a");
  }, [syncUrl]);

  const modeControl = (
    <SegmentedControl
      size="sm"
      block={isMobile}
      aria-label="위치 모드"
      value={active}
      onValueChange={handleModeChange}
      items={[
        { value: "a", label: "A 위치" },
        { value: "b", label: "B 비교" },
      ]}
    />
  );

  const panelContent = (
    <ResultPanel
      meta={meta}
      pinA={pins.a}
      pinB={pins.b}
      loading={loading}
      error={error}
      category={category}
      onCategoryChange={setCategory}
      selectedBrand={selectedBrand}
      onSelectStore={handleSelectStore}
      onShare={handleShare}
      onStartCompare={() => handleModeChange("b")}
      onClearCompare={handleClearCompare}
      onLocate={handleLocateClick}
      onNavigate={navigate}
    />
  );

  return (
    <div className="sg-shell">
      {!isMobile && (
        <AppShell.Bar
          start={
            <div className="sg-bar-brand">
              <Button
                variant="ghost"
                size="sm"
                href="/"
                icon={<Icon name="map-pin" size="sm" />}
                onClick={(e) => {
                  e.preventDefault();
                  navigate("/");
                }}
              >
                몇세권
              </Button>
            </div>
          }
          center={
            <div className="sg-bar-search">
              <PlaceSearch onSelect={handleSelectSearch} size="md" />
            </div>
          }
          end={
            <div className="sg-bar-actions">
              {modeControl}
              <Button
                variant="ghost"
                size="sm"
                href="/ranking"
                icon={<Icon name="crown" size="sm" />}
                onClick={(e) => {
                  e.preventDefault();
                  navigate("/ranking");
                }}
              >
                랭킹
              </Button>
              <IconButton
                label="기준과 출처"
                size="md"
                variant="plain"
                href="/about"
                onClick={(e) => {
                  e.preventDefault();
                  navigate("/about");
                }}
              >
                <Icon name="info" size="sm" />
              </IconButton>
            </div>
          }
        />
      )}

      <div className="sg-workspace">
        {isMobile && (
          <div ref={mobileTopRef} className="sg-mobile-top">
            <div className="sg-mobile-top-row">
              <Button
                variant="ghost"
                size="sm"
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  navigate("/");
                }}
              >
                몇세권
              </Button>
              <div className="sg-mobile-search">
                <PlaceSearch onSelect={handleSelectSearch} onFocus={() => setSnap(SNAP_PEEK)} size="md" />
              </div>
            </div>
            {modeControl}
          </div>
        )}

        <MapStage
          locating={locating}
          onZoomIn={() => mapRef.current?.zoomBy(1)}
          onZoomOut={() => mapRef.current?.zoomBy(-1)}
          onLocate={handleLocateClick}
          onOpenRanking={() => navigate("/ranking")}
          onOpenAbout={() => navigate("/about")}
          mobileHeaderHeight={mobileHeaderH}
          isMobile={isMobile}
        />

        {!isMobile && (
          <aside className="sg-side-panel" aria-label="세권 결과">
            <div className="sg-side-scroll">{panelContent}</div>
          </aside>
        )}
      </div>

      {isMobile && (
        <BottomSheet.Root
          open
          modal={false}
          dismissible={false}
          snapPoints={MOBILE_SNAPS}
          snapPoint={snap}
          onSnapPointChange={(next) => {
            if (next !== null) setSnap(next);
          }}
        >
          <BottomSheet.Content aria-label="세권 판정 결과">
            <BottomSheet.Body>{panelContent}</BottomSheet.Body>
          </BottomSheet.Content>
        </BottomSheet.Root>
      )}

      <ShareDialog open={shareOpen} onOpenChange={setShareOpen} summaryText={shareInfo.text} shareUrl={shareInfo.url} />
      <LocationConsentDialog
        open={locDialogOpen}
        onOpenChange={setLocDialogOpen}
        onConfirm={handleConfirmLocation}
        onNavigate={navigate}
      />
    </div>
  );
}

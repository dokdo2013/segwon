import * as React from "react";
import { Autocomplete, Icon, type AutocompleteGroup, type AutocompleteOption } from "@dokdo2013/hana-ui-react";
import type { SearchHit } from "../constants";

const RECENT_KEY = "segwon.recent";
const CLEAR_RECENT_VALUE = "__clear_recent__";

function loadRecent(): SearchHit[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]") as SearchHit[];
    return Array.isArray(raw) ? raw.slice(0, 5) : [];
  } catch {
    return [];
  }
}

function saveRecent(hit: SearchHit): SearchHit[] {
  const next = [hit, ...loadRecent().filter((x) => x.name !== hit.name)].slice(0, 5);
  try {
    localStorage.setItem(
      RECENT_KEY,
      JSON.stringify(next.map(({ name, addr, lat, lng, cat }) => ({ name, addr, lat, lng, cat }))),
    );
  } catch {
    /* 저장 불가 환경 무시 */
  }
  return next;
}

function clearRecentStorage() {
  try {
    localStorage.removeItem(RECENT_KEY);
  } catch {
    /* 무시 */
  }
}

export function PlaceSearch({
  onSelect,
  onFocus,
  size = "md",
}: {
  onSelect: (hit: SearchHit) => void;
  onFocus?: () => void;
  size?: "sm" | "md" | "lg";
}) {
  const [query, setQuery] = React.useState("");
  const [recent, setRecent] = React.useState<SearchHit[]>(() => loadRecent());
  const [hits, setHits] = React.useState<SearchHit[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const seqRef = React.useRef(0);

  const runSearch = React.useCallback(async (q: string) => {
    const trimmed = q.trim();
    const seq = ++seqRef.current;
    if (trimmed.length < 2) {
      setHits([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`);
      if (!res.ok) throw new Error("search failed");
      const json = (await res.json()) as { items?: SearchHit[] };
      if (seq !== seqRef.current) return;
      setHits(json.items ?? []);
    } catch {
      if (seq === seqRef.current) setHits([]);
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      seqRef.current++;
      setHits([]);
      setLoading(false);
      return;
    }
    const timer = window.setTimeout(() => void runSearch(trimmed), 250);
    return () => window.clearTimeout(timer);
  }, [query, runSearch]);

  const hitMap = React.useMemo(() => {
    const map = new Map<string, SearchHit>();
    for (const h of [...hits, ...recent]) {
      map.set(`${h.lat},${h.lng},${h.name}`, h);
    }
    return map;
  }, [hits, recent]);

  const items = React.useMemo<AutocompleteOption[] | AutocompleteGroup[]>(() => {
    const trimmed = query.trim();
    if (trimmed.length >= 2) {
      return hits.map((h) => ({
        value: `${h.lat},${h.lng},${h.name}`,
        label: h.name,
        description: h.addr,
        icon: <Icon name="map-pin" size="sm" />,
      }));
    }
    if (!recent.length) return [];
    return [
      {
        label: "최근 찾은 곳",
        items: [
          ...recent.map((h) => ({
            value: `${h.lat},${h.lng},${h.name}`,
            label: h.name,
            description: h.addr,
            icon: <Icon name="history" size="sm" />,
          })),
          {
            value: CLEAR_RECENT_VALUE,
            label: "최근 기록 지우기",
            icon: <Icon name="delete" size="sm" />,
          },
        ],
      },
    ];
  }, [query, hits, recent]);

  const handleSubmit = React.useCallback(
    (_value: string, option?: AutocompleteOption) => {
      if (!option) {
        if (query.trim().length >= 2) {
          void runSearch(query);
          setOpen(true);
        }
        return;
      }
      if (option.value === CLEAR_RECENT_VALUE) {
        clearRecentStorage();
        setRecent([]);
        setQuery("");
        setOpen(false);
        return;
      }
      const picked = hitMap.get(option.value);
      if (!picked) return;
      setRecent(saveRecent(picked));
      setQuery(picked.name);
      setOpen(false);
      onSelect(picked);
    },
    [hitMap, onSelect, query, runSearch],
  );

  return (
    <div onFocus={onFocus}>
      <Autocomplete
        items={items}
        value={query}
        onValueChange={(v) => {
          setQuery(v);
          setOpen(true);
        }}
        open={open}
        onOpenChange={setOpen}
        onSubmit={handleSubmit}
        filter={null}
        loading={loading}
        loadingText="찾는 중"
        emptyText="검색 결과 없음"
        placeholder="동네, 주소, 역 이름"
        aria-label="위치 검색"
        size={size}
        pill
      />
    </div>
  );
}

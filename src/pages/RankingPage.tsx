import * as React from "react";
import {
  Button,
  Card,
  Chip,
  ChipGroup,
  DescriptionList,
  EmptyState,
  Icon,
  Link,
  List,
  ListRow,
  SectionTitle,
  SegmentedControl,
  Skeleton,
  Stat,
  StatGroup,
  Tag,
  Text,
  TextField,
} from "@dokdo2013/hana-ui-react";
import {
  fmtRankDelta,
  fmtTopPercent,
  shortSido,
  topPercentFromRank,
  type DongRank,
  type RankSummary,
} from "../ranking";
import { useRouter } from "../router";
import { SubPageShell } from "./SubPageShell";

type RankTab = "spots" | "dongs" | "sgg";
type DongSort = "peak" | "med";

const PAGE_STEP = 50;

function normQuery(s: string): string {
  return s.replace(/\s+/g, "").toLowerCase();
}

function renderDelta(delta: number | null) {
  const txt = fmtRankDelta(delta);
  if (!txt) return null;
  return (
    <Tag tone={delta! > 0 ? "success" : "danger"} size="sm">
      {txt}
    </Tag>
  );
}

function renderRankBadge(rank: number) {
  const tone = rank === 1 ? "accent" : rank <= 3 ? "violet" : "neutral";
  return (
    <Tag tone={tone} size="sm" variant={rank <= 3 ? "subtle" : "outline"}>
      {rank}
    </Tag>
  );
}

export function RankingPage() {
  const { navigate } = useRouter();
  const [summary, setSummary] = React.useState<RankSummary | null>(null);
  const [dongs, setDongs] = React.useState<DongRank[] | null>(null);
  const [error, setError] = React.useState(false);

  const [tab, setTab] = React.useState<RankTab>(() => {
    const q = new URLSearchParams(window.location.search).get("tab");
    if (q === "dongs" || q === "sgg") return q;
    return "spots";
  });
  const [sido, setSido] = React.useState("all");
  const [query, setQuery] = React.useState(() => new URLSearchParams(window.location.search).get("q") || "");
  const [dongSort, setDongSort] = React.useState<DongSort>("peak");
  const [limit, setLimit] = React.useState(PAGE_STEP);

  React.useEffect(() => {
    let alive = true;
    Promise.all([
      fetch("/data/rank/summary.json").then((r) => {
        if (!r.ok) throw new Error("summary");
        return r.json() as Promise<RankSummary>;
      }),
      fetch("/data/rank/dongs.json").then((r) => {
        if (!r.ok) throw new Error("dongs");
        return r.json() as Promise<DongRank[]>;
      }),
    ])
      .then(([s, d]) => {
        if (!alive) return;
        setSummary(s);
        setDongs(d);
      })
      .catch(() => {
        if (alive) setError(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const handleTabChange = React.useCallback((next: string) => {
    setTab(next as RankTab);
    setLimit(PAGE_STEP);
  }, []);

  const handleSidoChange = React.useCallback((next: string[]) => {
    setSido(next[0] ?? "all");
    setLimit(PAGE_STEP);
  }, []);

  const openOnMap = React.useCallback(
    (lat: number, lng: number, label: string, hex?: [number, number]) => {
      const sp = new URLSearchParams();
      sp.set("a", `${lat.toFixed(5)},${lng.toFixed(5)}`);
      sp.set("an", label.slice(0, 40));
      if (hex) sp.set("hex", `${hex[0]},${hex[1]}`);
      navigate(`/?${sp.toString()}`);
    },
    [navigate],
  );

  const filteredSpots = React.useMemo(() => {
    if (!summary) return [];
    const qn = normQuery(query);
    return summary.spots.filter((sp) => {
      if (sido !== "all" && sp.sido !== sido) return false;
      if (qn && !normQuery(`${sp.adm_nm}${sp.hint}`).includes(qn)) return false;
      return true;
    });
  }, [summary, sido, query]);

  const filteredDongs = React.useMemo(() => {
    if (!dongs) return [];
    const qn = normQuery(query);
    const list = dongs.filter((d) => {
      if (sido !== "all" && d.sido !== sido) return false;
      if (qn && !normQuery(`${d.nm}${shortSido(d.sido)}${d.sgg}${d.dong}`).includes(qn)) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (dongSort === "med") {
        return a.med_rank - b.med_rank || a.rank - b.rank;
      }
      return a.rank - b.rank || b.stores - a.stores;
    });
  }, [dongs, sido, query, dongSort]);

  const filteredSgg = React.useMemo(() => {
    if (!summary) return [];
    const qn = normQuery(query);
    return summary.sgg.filter((s) => {
      if (sido !== "all" && s.sido !== sido) return false;
      if (qn && !normQuery(`${s.sido}${shortSido(s.sido)}${s.sgg}${s.top_dong}`).includes(qn)) return false;
      return true;
    });
  }, [summary, sido, query]);

  const topSpot = summary?.spots[0];

  return (
    <SubPageShell
      title="전국 몇세권 랭킹"
      subtitle="육각형 생활권 스팟 TOP 100과 최신 행정구역 기반 전국 순위"
      maxWidth="wide"
    >
      {error ? (
        <EmptyState
          tone="error"
          title="랭킹 데이터를 불러오지 못했습니다"
          description="잠시 뒤 다시 시도해 주세요."
        />
      ) : !summary || !dongs ? (
        <div className="sg-loading-stack">
          <Skeleton variant="rect" height={96} />
          <Skeleton variant="rect" height={44} />
          <Skeleton variant="rect" height={240} />
        </div>
      ) : (
        <>
          <Card variant="inset" size="md">
            <StatGroup columns={3} divided>
              <Stat
                label="전국 1위 스팟"
                value={topSpot ? topSpot.segwon : 0}
                unit="세권"
                note={topSpot ? `${shortSido(topSpot.sido)} ${topSpot.sgg} ${topSpot.dong}` : undefined}
                size="lg"
              />
              <Stat
                label="생활권 육각형"
                value={summary.hex.total_active.toLocaleString("ko-KR")}
                unit="구역"
                note={`반경 ${Math.round(summary.hex.radius_km * 1000)}m · 1세권 이상`}
                size="md"
              />
              <Stat
                label="최신 행정동"
                value={summary.dong_total.toLocaleString("ko-KR")}
                unit="동"
                note={`행정구역 ${summary.adm_version} · 기준 ${summary.date}`}
                size="md"
              />
            </StatGroup>
          </Card>

          <div className="sg-rank-controls">
            <SegmentedControl
              block
              size="md"
              aria-label="랭킹 보기 종류"
              value={tab}
              onValueChange={handleTabChange}
              items={[
                { value: "spots", label: "최강 스팟 TOP 100", count: summary.spots.length },
                { value: "dongs", label: "행정동 랭킹", count: summary.dong_total },
                { value: "sgg", label: "시군구 랭킹", count: summary.sgg_total },
              ]}
            />

            <div className="sg-rank-filter-row">
              <div className="sg-rank-search">
                <TextField
                  size="md"
                  value={query}
                  onValueChange={(v) => {
                    setQuery(v);
                    setLimit(PAGE_STEP);
                  }}
                  clearable
                  onClear={() => setQuery("")}
                  leading={<Icon name="search" size="sm" />}
                  placeholder={
                    tab === "spots"
                      ? "스팟 지역·도로명 검색 (예: 서면, 신촌, 강남)"
                      : tab === "dongs"
                        ? "우리 동네 검색 (예: 역삼1동, 동탄4동, 부전2동)"
                        : "시군구 검색 (예: 부산진구, 화성시 동탄구)"
                  }
                  aria-label="랭킹 검색"
                />
              </div>
              {tab === "dongs" && (
                <SegmentedControl
                  size="sm"
                  aria-label="행정동 정렬 기준"
                  value={dongSort}
                  onValueChange={(v) => {
                    setDongSort(v as DongSort);
                    setLimit(PAGE_STEP);
                  }}
                  items={[
                    { value: "peak", label: "최고점 순" },
                    { value: "med", label: "생활권 중앙값 순" },
                  ]}
                />
              )}
            </div>

            <ChipGroup
              layout="scroll"
              size="sm"
              aria-label="시도 필터"
              value={[sido]}
              onValueChange={handleSidoChange}
            >
              <Chip value="all">전국</Chip>
              {summary.sidos.map((s) => (
                <Chip key={s.sido} value={s.sido}>
                  {shortSido(s.sido)}
                </Chip>
              ))}
            </ChipGroup>
          </div>

          {tab === "spots" && (
            <section className="sg-section-block" aria-label="전국 최강 육각형 스팟">
              <SectionTitle
                as="h2"
                note={filteredSpots.length}
                trailing={
                  <Tag tone="accent" size="sm">
                    육각형 구역 · 반경 515m
                  </Tag>
                }
              >
                전국 최강 스팟 TOP 100
              </SectionTitle>
              {filteredSpots.length === 0 ? (
                <EmptyState size="compact" title="조건에 맞는 스팟 없음" />
              ) : (
                <List variant="inset" aria-label="전국 최강 스팟 목록">
                  {filteredSpots.map((sp) => {
                    const placeLabel = `${shortSido(sp.sido)} ${sp.sgg} ${sp.dong}`.trim() || "스팟";
                    return (
                      <ListRow
                        key={`${sp.q}_${sp.r}`}
                        density="compact"
                        leading={renderRankBadge(sp.rank)}
                        leadingSize="sm"
                        onClick={() => openOnMap(sp.lat, sp.lng, placeLabel, [sp.q, sp.r])}
                        title={
                          <span className="sg-row-title-wrap">
                            <Text variant="label" weight="semibold" truncate>
                              {placeLabel}
                            </Text>
                            {renderDelta(sp.delta)}
                          </span>
                        }
                        subtitle={
                          <Text variant="caption" color="secondary" truncate>
                            {sp.hint ? `${sp.hint} 인근 · ` : ""}초세권 {sp.cho}개 · 10분 내 {sp.stores}곳
                          </Text>
                        }
                        trailing={
                          <div className="sg-row-metrics">
                            <div className="sg-metric-stack">
                              <Text variant="callout" weight="semibold" tabular>
                                {sp.segwon}세권
                              </Text>
                              <Text variant="caption-2" color="tertiary" tabular>
                                전국 {sp.rank}위
                              </Text>
                            </div>
                            <Icon name="chevron-right" size="sm" />
                          </div>
                        }
                      />
                    );
                  })}
                </List>
              )}
            </section>
          )}

          {tab === "dongs" && (
            <section className="sg-section-block" aria-label="전국 행정동 랭킹">
              <SectionTitle
                as="h2"
                note={filteredDongs.length.toLocaleString("ko-KR")}
                trailing={
                  <Tag tone="neutral" size="sm">
                    {dongSort === "peak" ? "동네 최고점 기준" : "동네 생활권 중앙값 기준"}
                  </Tag>
                }
              >
                우리 동네(행정동) 랭킹
              </SectionTitle>
              {filteredDongs.length === 0 ? (
                <EmptyState size="compact" title="검색된 행정동 없음" />
              ) : (
                <>
                  <List variant="inset" aria-label="행정동 랭킹 목록">
                    {filteredDongs.slice(0, limit).map((d) => {
                      const rk = dongSort === "med" ? d.med_rank : d.rank;
                      const pct = topPercentFromRank(rk, summary.dong_total);
                      return (
                        <ListRow
                          key={d.cd}
                          density="compact"
                          leading={renderRankBadge(rk)}
                          leadingSize="sm"
                          onClick={() => openOnMap(d.lat, d.lng, d.nm)}
                          title={
                            <span className="sg-row-title-wrap">
                              <Text variant="label" weight="semibold">
                                {d.dong}
                              </Text>
                              <Text variant="caption" color="secondary" truncate>
                                {shortSido(d.sido)} {d.sgg}
                              </Text>
                              {dongSort === "peak" && renderDelta(d.delta)}
                            </span>
                          }
                          subtitle={
                            <Text variant="caption" color="secondary" truncate>
                              {fmtTopPercent(pct)} · {shortSido(d.sido)} {d.sido_rank}/{d.sido_total} · {d.sgg}{" "}
                              {d.sgg_rank}/{d.sgg_total}
                            </Text>
                          }
                          trailing={
                            <div className="sg-row-metrics">
                              <div className="sg-metric-stack">
                                <Text variant="callout" weight="semibold" tabular>
                                  {dongSort === "med" ? `중앙 ${d.med}세권` : `${d.peak}세권`}
                                </Text>
                                <Text variant="caption-2" color="tertiary" tabular>
                                  {dongSort === "med"
                                    ? `최고 ${d.peak} · 초${d.cho}`
                                    : `중앙 ${d.med} · 초${d.cho}`}
                                </Text>
                              </div>
                              <Icon name="chevron-right" size="sm" />
                            </div>
                          }
                        />
                      );
                    })}
                  </List>
                  {filteredDongs.length > limit && (
                    <div className="sg-rank-more">
                      <Button variant="secondary" size="md" onClick={() => setLimit((n) => n + PAGE_STEP)}>
                        더 보기 ({Math.min(limit, filteredDongs.length).toLocaleString("ko-KR")} /{" "}
                        {filteredDongs.length.toLocaleString("ko-KR")})
                      </Button>
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {tab === "sgg" && (
            <section className="sg-section-block" aria-label="전국 시군구 랭킹">
              <SectionTitle as="h2" note={filteredSgg.length}>
                시군구 랭킹
              </SectionTitle>
              {filteredSgg.length === 0 ? (
                <EmptyState size="compact" title="검색된 시군구 없음" />
              ) : (
                <List variant="inset" aria-label="시군구 랭킹 목록">
                  {filteredSgg.slice(0, limit).map((s) => {
                    const pct = topPercentFromRank(s.rank, summary.sgg_total);
                    return (
                      <ListRow
                        key={`${s.sido}_${s.sgg}`}
                        density="compact"
                        leading={renderRankBadge(s.rank)}
                        leadingSize="sm"
                        onClick={() => openOnMap(s.lat, s.lng, `${s.sido} ${s.sgg} ${s.top_dong}`)}
                        title={
                          <span className="sg-row-title-wrap">
                            <Text variant="label" weight="semibold" truncate>
                              {shortSido(s.sido)} {s.sgg}
                            </Text>
                            {renderDelta(s.delta)}
                          </span>
                        }
                        subtitle={
                          <Text variant="caption" color="secondary" truncate>
                            {fmtTopPercent(pct)} · 1위 {s.top_dong} · {s.dongs}개 동 · 지점{" "}
                            {s.stores.toLocaleString("ko-KR")}곳
                          </Text>
                        }
                        trailing={
                          <div className="sg-row-metrics">
                            <div className="sg-metric-stack">
                              <Text variant="callout" weight="semibold" tabular>
                                {s.peak}세권
                              </Text>
                              <Text variant="caption-2" color="tertiary" tabular>
                                동 중앙 {s.med}
                              </Text>
                            </div>
                            <Icon name="chevron-right" size="sm" />
                          </div>
                        }
                      />
                    );
                  })}
                </List>
              )}
            </section>
          )}

          <Card variant="outline" title="랭킹 산출 기준과 출처">
            <DescriptionList
              divided
              labelWidth="120px"
              items={[
                {
                  label: "육각형 구역",
                  value: `외접 반경 ${Math.round(summary.hex.radius_km * 1000)}m(도보 10분 세권 반경 일치, 중심 간 ${Math.round(summary.hex.spacing_km * 1000)}m, 면적 ${summary.hex.area_km2.toFixed(2)}km²). 각 구역 내 최고점을 구하고, TOP 100은 인접 1링 중복을 제거합니다.`,
                },
                {
                  label: "행정동 집계",
                  value: `${summary.adm_version} 기준 전국 ${summary.dong_total.toLocaleString("ko-KR")}개 행정동별 최고점(피크)과 생활권 중앙값을 함께 산출합니다. 동점은 3분 초세권·중앙값·지점 수 순으로 가릅니다.`,
                },
                {
                  label: "상위 % 기준",
                  value: `위치 상위 %는 전국 1세권 이상 생활권 육각형 ${summary.hex.total_active.toLocaleString("ko-KR")}구역 기준, 동네 상위 %는 전국 ${summary.dong_total.toLocaleString("ko-KR")}개 행정동 기준입니다.`,
                },
                {
                  label: "갱신 주기",
                  value: `매주 월요일 새벽 지점 수집과 함께 자동 재계산되며 전주 대비 순위 변동을 표시합니다 (기준 ${summary.date}).`,
                },
                {
                  label: "경계 출처",
                  value: (
                    <Text variant="body" color="primary">
                      통계청{" "}
                      <Link href="https://sgis.kostat.go.kr" target="_blank" rel="noopener noreferrer">
                        SGIS
                      </Link>
                      (공공누리 제1유형) 행정동 경계 가공:{" "}
                      <Link href="https://github.com/vuski/admdongkor" target="_blank" rel="noopener noreferrer">
                        vuski/admdongkor
                      </Link>{" "}
                      (CC BY 4.0)
                    </Text>
                  ),
                },
              ]}
            />
          </Card>
        </>
      )}
    </SubPageShell>
  );
}

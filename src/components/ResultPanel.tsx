import * as React from "react";
import {
  Button,
  Card,
  Chip,
  ChipGroup,
  EmptyState,
  Icon,
  IconButton,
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
} from "@dokdo2013/hana-ui-react";
import { fmtDistance, fmtWalk, summarize, type BrandResult, type Meta, type Store } from "../geo";
import { fmtTopPercent, shortSido } from "../ranking";
import {
  BUNDLE_TO_CATEGORY,
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  TIER_SECTIONS,
  naverMapLink,
  storeCountLabel,
  type Pin,
} from "../constants";
import { BrandAvatar } from "./BrandAvatar";

type CompareFilter = "all" | "a" | "b";

export function ResultPanel({
  meta,
  pinA,
  pinB,
  loading,
  error,
  category,
  onCategoryChange,
  selectedBrand,
  onSelectStore,
  onShare,
  onStartCompare,
  onClearCompare,
  onLocate,
  onNavigate,
}: {
  meta: Meta | null;
  pinA?: Pin;
  pinB?: Pin;
  loading: boolean;
  error: string | null;
  category: string;
  onCategoryChange: (cat: string) => void;
  selectedBrand: string | null;
  onSelectStore: (brandId: string, store: Store) => void;
  onShare: () => void;
  onStartCompare: () => void;
  onClearCompare: () => void;
  onLocate: () => void;
  onNavigate: (to: string) => void;
}) {
  const [cmpFilter, setCmpFilter] = React.useState<CompareFilter>("all");

  const activeA = pinA?.results ? pinA : undefined;
  const activeB = pinB?.results ? pinB : undefined;

  const footer = (
    <footer className="sg-panel-footer">
      {meta && (
        <Text variant="caption" color="tertiary" tabular>
          기준 {meta.date} ({meta.brands.filter((b) => b.count > 0).length}개 브랜드,{" "}
          {meta.brands.reduce((s, b) => s + b.count, 0).toLocaleString("ko-KR")}개 지점)
        </Text>
      )}
      <nav className="sg-footer-links" aria-label="서비스 정보">
        {[
          { to: "/ranking", label: "전국 랭킹" },
          { to: "/about", label: "기준과 출처" },
          { to: "/terms", label: "이용약관" },
          { to: "/privacy", label: "개인정보처리방침" },
          { to: "/location", label: "위치정보 안내" },
        ].map((item) => (
          <Link
            key={item.to}
            href={item.to}
            variant="quiet"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(item.to);
            }}
          >
            <Text variant="caption" color={item.to === "/privacy" ? "primary" : "secondary"} weight={item.to === "/privacy" ? "semibold" : "regular"}>
              {item.label}
            </Text>
          </Link>
        ))}
        <Link href="https://github.com/dokdo2013/segwon" target="_blank" rel="noopener noreferrer" variant="quiet">
          <Text variant="caption" color="secondary">
            GitHub
          </Text>
        </Link>
      </nav>
    </footer>
  );

  if (error) {
    return (
      <div className="sg-panel-stack">
        <EmptyState tone="error" title="불러오기 실패" description={error} />
        {footer}
      </div>
    );
  }

  if (loading) {
    return (
      <div className="sg-panel-stack" aria-busy="true">
        <div className="sg-loading-stack">
          <Skeleton variant="text" width="42%" />
          <Skeleton variant="rect" height={84} />
          <Skeleton variant="rect" height={56} />
          <Skeleton variant="rect" height={56} />
          <Skeleton variant="rect" height={56} />
        </div>
        {footer}
      </div>
    );
  }

  if (!meta || (!activeA && !activeB)) {
    return (
      <div className="sg-panel-stack">
        <EmptyState
          icon={<Icon name="map-pin" size="lg" />}
          title="지도를 눌러 위치 선택"
          action={
            <div className="sg-hello-actions">
              <Button variant="secondary" size="md" icon={<Icon name="crosshair" size="sm" />} onClick={onLocate}>
                내 위치
              </Button>
              <Button
                variant="outline"
                size="md"
                href="/ranking"
                icon={<Icon name="crown" size="sm" />}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate("/ranking");
                }}
              >
                전국 랭킹
              </Button>
            </div>
          }
        />
        <div className="sg-hello-tiers" aria-label="세권 기준">
          <Tag tone="success" size="md">
            초세권 3분
          </Tag>
          <Tag tone="accent" size="md">
            세권 10분
          </Tag>
          <Tag tone="warning" size="md">
            배달 추정 30분
          </Tag>
        </div>
        {footer}
      </div>
    );
  }

  const renderCategoryFilter = (rs: BrandResult[], showCount = true) => {
    const counts = new Map<string, number>();
    let totalSegwon = 0;
    if (showCount) {
      for (const r of rs) {
        if (r.tier === 3 || r.tier === 10) {
          const cat = meta.brands[r.brand].category;
          counts.set(cat, (counts.get(cat) ?? 0) + 1);
          totalSegwon++;
        }
      }
    }
    return (
      <ChipGroup
        layout="scroll"
        size="sm"
        aria-label="업종 분류"
        value={[category]}
        onValueChange={(next) => onCategoryChange(next[0] ?? "all")}
      >
        <Chip value="all" count={showCount ? totalSegwon || undefined : undefined}>
          전체
        </Chip>
        {CATEGORY_ORDER.map((cat) => (
          <Chip key={cat} value={cat} count={showCount ? counts.get(cat) : undefined}>
            {CATEGORY_LABELS[cat]}
          </Chip>
        ))}
      </ChipGroup>
    );
  };

  /* ── 두 곳 비교 모드 ── */
  if (activeA && activeB) {
    const ra = activeA.results!;
    const rb = activeB.results!;
    const sa = summarize(meta, ra);
    const sb = summarize(meta, rb);

    const pairs = ra
      .filter((x) => category === "all" || meta.brands[x.brand].category === category)
      .map((x) => {
        const y = rb[x.brand];
        const winner: "tie" | "a" | "b" =
          Math.abs(x.walkMin - y.walkMin) < 0.5 ? "tie" : x.walkMin < y.walkMin ? "a" : "b";
        return { x, y, winner, brand: meta.brands[x.brand] };
      })
      .sort((p, q) => Math.min(p.x.walkMin, p.y.walkMin) - Math.min(q.x.walkMin, q.y.walkMin));

    const winA = pairs.filter((p) => p.winner === "a").length;
    const winB = pairs.filter((p) => p.winner === "b").length;
    const visiblePairs = pairs.filter((p) => cmpFilter === "all" || p.winner === cmpFilter);

    return (
      <div className="sg-panel-stack">
        <div className="sg-place-header">
          <div className="sg-place-title">
            <Icon name="repeat" size="sm" />
            <Text variant="headline" weight="semibold">
              두 곳 비교
            </Text>
          </div>
          <div className="sg-place-actions">
            <Button variant="secondary" size="sm" icon={<Icon name="share-ios" size="sm" />} onClick={onShare}>
              공유
            </Button>
            <Button variant="ghost" size="sm" onClick={onClearCompare}>
              종료
            </Button>
          </div>
        </div>

        <div className="sg-cmp-places">
          <Card variant="inset" size="sm">
            <div className="sg-cmp-place-head">
              <Tag tone="accent" size="sm">
                A
              </Tag>
              <Text variant="callout" weight="medium" truncate>
                {activeA.title}
              </Text>
            </div>
            <Stat
              label="10분 세권"
              value={sa.segwon.length}
              unit="세권"
              note={
                activeA.rankInfo?.spotTopPct != null
                  ? `${winA}개 가까움 · ${fmtTopPercent(activeA.rankInfo.spotTopPct)}`
                  : `${winA}개 가까움`
              }
              size="md"
            />
          </Card>
          <Card variant="inset" size="sm">
            <div className="sg-cmp-place-head">
              <Tag tone="violet" size="sm">
                B
              </Tag>
              <Text variant="callout" weight="medium" truncate>
                {activeB.title}
              </Text>
            </div>
            <Stat
              label="10분 세권"
              value={sb.segwon.length}
              unit="세권"
              note={
                activeB.rankInfo?.spotTopPct != null
                  ? `${winB}개 가까움 · ${fmtTopPercent(activeB.rankInfo.spotTopPct)}`
                  : `${winB}개 가까움`
              }
              size="md"
            />
          </Card>
        </div>

        <SegmentedControl
          block
          size="sm"
          aria-label="비교 결과 필터"
          value={cmpFilter}
          onValueChange={(v) => setCmpFilter(v as CompareFilter)}
          items={[
            { value: "all", label: "전체", count: pairs.length },
            { value: "a", label: "A 우세", count: winA },
            { value: "b", label: "B 우세", count: winB },
          ]}
        />

        {renderCategoryFilter(ra, false)}

        {visiblePairs.length === 0 ? (
          <EmptyState size="compact" title="해당 브랜드 없음" />
        ) : (
          <List variant="inset" aria-label="브랜드별 비교">
            {visiblePairs.map(({ x, y, winner, brand }) => (
              <ListRow
                key={brand.id}
                density="compact"
                leading={<BrandAvatar id={brand.id} name={brand.name} size="sm" />}
                leadingSize="sm"
                title={
                  <span className="sg-row-title-wrap">
                    <Text variant="label" weight="semibold">
                      {brand.label}
                    </Text>
                    <Text variant="caption" color="secondary" truncate>
                      {brand.name}
                    </Text>
                  </span>
                }
                subtitle={
                  winner === "tie" ? (
                    <Text variant="caption" color="tertiary">
                      비슷함
                    </Text>
                  ) : (
                    <Tag tone={winner === "a" ? "accent" : "violet"} size="sm">
                      {winner === "a" ? "A 우세" : "B 우세"}
                    </Tag>
                  )
                }
                trailing={
                  <div className="sg-cmp-metrics">
                    <div className="sg-cmp-col">
                      <Text
                        variant="callout"
                        weight={winner === "a" ? "semibold" : "regular"}
                        color={winner === "a" ? "primary" : "tertiary"}
                        tabular
                      >
                        {fmtWalk(x.walkMin)}
                      </Text>
                      <Text variant="caption-2" color="tertiary">
                        A
                      </Text>
                    </div>
                    <div className="sg-cmp-col">
                      <Text
                        variant="callout"
                        weight={winner === "b" ? "semibold" : "regular"}
                        color={winner === "b" ? "primary" : "tertiary"}
                        tabular
                      >
                        {fmtWalk(y.walkMin)}
                      </Text>
                      <Text variant="caption-2" color="tertiary">
                        B
                      </Text>
                    </div>
                  </div>
                }
              />
            ))}
          </List>
        )}

        {footer}
      </div>
    );
  }

  /* ── 단일 위치 모드 ── */
  const pin = (activeA ?? activeB)!;
  const rs = pin.results!;
  const summary = summarize(meta, rs);
  const sorted = [...rs]
    .filter((r) => category === "all" || meta.brands[r.brand].category === category)
    .sort((a, b) => a.walkMin - b.walkMin);

  return (
    <div className="sg-panel-stack">
      <div className="sg-place-header">
        <div className="sg-place-title">
          <Icon name="map-pin" size="sm" />
          <Text variant="headline" weight="semibold" truncate>
            {pin.title}
          </Text>
        </div>
        <div className="sg-place-actions">
          <Button variant="secondary" size="sm" icon={<Icon name="share-ios" size="sm" />} onClick={onShare}>
            공유
          </Button>
          <Button variant="outline" size="sm" icon={<Icon name="repeat" size="sm" />} onClick={onStartCompare}>
            비교
          </Button>
        </div>
      </div>

      <Card variant="inset" size="md">
        <StatGroup columns={3} divided>
          <Stat label="10분 세권" value={summary.segwon.length} unit="세권" size="lg" />
          <Stat label="3분 초세권" value={summary.cho.length} unit="개" tone="success" size="md" />
          <Stat label="배달 추정" value={summary.delivery.length} unit="개" tone="warning" size="md" />
        </StatGroup>
      </Card>

      {pin.rankInfo && (
        <List variant="inset" aria-label="전국 순위">
          <ListRow
            density="compact"
            leading={<Icon name="crown" size="sm" />}
            leadingSize="sm"
            onClick={() => {
              const dong = pin.rankInfo?.dong;
              onNavigate(dong ? `/ranking?tab=dongs&q=${encodeURIComponent(dong.dong)}` : "/ranking");
            }}
            title={
              <span className="sg-row-title-wrap">
                {pin.rankInfo.spotTopPct !== null && (
                  <Tag tone="accent" size="sm">
                    전국 {fmtTopPercent(pin.rankInfo.spotTopPct)}
                  </Tag>
                )}
                <Text variant="label" weight="semibold" truncate>
                  {pin.rankInfo.dong
                    ? `${shortSido(pin.rankInfo.dong.sido)} ${pin.rankInfo.dong.sgg} ${pin.rankInfo.dong.dong}`
                    : "전국 몇세권 랭킹"}
                </Text>
              </span>
            }
            subtitle={
              pin.rankInfo.dong ? (
                <Text variant="caption" color="secondary" truncate>
                  동네 전국 {pin.rankInfo.dong.rank.toLocaleString("ko-KR")}위 /{" "}
                  {pin.rankInfo.dongTotal.toLocaleString("ko-KR")}동 ({fmtTopPercent(pin.rankInfo.dongTopPct)}) ·{" "}
                  {shortSido(pin.rankInfo.dong.sido)} {pin.rankInfo.dong.sido_rank}위
                </Text>
              ) : (
                <Text variant="caption" color="secondary">
                  전국 생활권 {pin.rankInfo.spotTotal.toLocaleString("ko-KR")}개 육각형 구역 기준
                </Text>
              )
            }
            trailing={<Icon name="chevron-right" size="sm" />}
          />
        </List>
      )}

      {summary.groups.length > 0 && (
        <div className="sg-section-block">
          <SectionTitle as="h2" note={summary.groups.length}>
            묶음 세권
          </SectionTitle>
          <ChipGroup
            layout="wrap"
            size="sm"
            aria-label="묶음 세권"
            value={
              Object.entries(BUNDLE_TO_CATEGORY)
                .filter(([, cat]) => cat === category)
                .map(([label]) => label)
            }
            onValueChange={(next) => {
              const picked = next[0];
              onCategoryChange(picked ? BUNDLE_TO_CATEGORY[picked] ?? "all" : "all");
            }}
          >
            {summary.groups.map((label) => (
              <Chip key={label} value={label}>
                {label}
              </Chip>
            ))}
          </ChipGroup>
        </div>
      )}

      {renderCategoryFilter(rs)}

      {TIER_SECTIONS.map((sec) => {
        const items = sorted.filter((r) => (sec.tier === null ? r.tier === null && r.store : r.tier === sec.tier));
        if (!items.length) return null;
        return (
          <section key={sec.label} className="sg-section-block" aria-label={sec.label}>
            <SectionTitle
              as="h3"
              note={items.length}
              trailing={
                <Tag tone={sec.tone} variant={sec.variant} size="sm">
                  {sec.timeLabel}
                </Tag>
              }
            >
              {sec.label}
            </SectionTitle>
            <List variant="inset" aria-label={sec.label}>
              {items.map((r) => {
                const brand = meta.brands[r.brand];
                const store = r.store;
                return (
                  <ListRow
                    key={brand.id}
                    density="compact"
                    selected={selectedBrand === brand.id}
                    leading={<BrandAvatar id={brand.id} name={brand.name} size="sm" />}
                    leadingSize="sm"
                    onClick={store ? () => onSelectStore(brand.id, store) : undefined}
                    title={
                      <span className="sg-row-title-wrap">
                        <Text variant="label" weight="semibold">
                          {brand.label}
                        </Text>
                        <Text variant="caption" color="secondary" truncate>
                          {brand.name}
                        </Text>
                      </span>
                    }
                    subtitle={
                      store ? (
                        <span className="sg-row-sub-wrap">
                          <Text variant="caption" color="secondary" truncate>
                            {store.name}
                          </Text>
                          {store.suspect && (
                            <Tag tone="warning" size="sm">
                              확인 필요
                            </Tag>
                          )}
                        </span>
                      ) : (
                        <Text variant="caption" color="tertiary">
                          지점 없음
                        </Text>
                      )
                    }
                    trailing={
                      <div className="sg-row-metrics">
                        <div className="sg-metric-stack">
                          <Text variant="callout" weight="semibold" tabular>
                            {fmtWalk(r.walkMin)}
                          </Text>
                          <span className="sg-metric-sub">
                            <Text variant="caption-2" color="tertiary" tabular>
                              {fmtDistance(r.km)}
                            </Text>
                            <Text variant="caption-2" color="tertiary" tabular>
                              {storeCountLabel(r)}
                            </Text>
                          </span>
                        </div>
                        {store && (
                          <IconButton
                            label={`${store.name} 네이버 지도`}
                            size="sm"
                            variant="plain"
                            href={naverMapLink(r)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Icon name="arrow-up-right" size="sm" />
                          </IconButton>
                        )}
                      </div>
                    }
                  />
                );
              })}
            </List>
          </section>
        );
      })}

      {footer}
    </div>
  );
}

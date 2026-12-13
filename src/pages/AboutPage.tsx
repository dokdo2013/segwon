import * as React from "react";
import {
  Card,
  Chip,
  ChipGroup,
  DescriptionList,
  EmptyState,
  Link,
  Skeleton,
  Table,
  Tag,
  Text,
} from "@dokdo2013/hana-ui-react";
import { CATEGORY_LABELS, CATEGORY_ORDER } from "../constants";
import type { BrandMeta, Meta } from "../geo";
import { BrandAvatar } from "../components/BrandAvatar";
import { SubPageShell } from "./SubPageShell";

export function AboutPage() {
  const [meta, setMeta] = React.useState<Meta | null>(null);
  const [error, setError] = React.useState(false);
  const [cat, setCat] = React.useState("all");

  React.useEffect(() => {
    let alive = true;
    fetch("/data/meta.json")
      .then((r) => {
        if (!r.ok) throw new Error("failed");
        return r.json() as Promise<Meta>;
      })
      .then((m) => {
        if (alive) setMeta(m);
      })
      .catch(() => {
        if (alive) setError(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const rows = React.useMemo<BrandMeta[]>(() => {
    if (!meta) return [];
    return meta.brands.filter((b) => cat === "all" || b.category === cat);
  }, [meta, cat]);

  return (
    <SubPageShell title="기준과 출처" subtitle="판정 기준과 브랜드별 지점 수록 현황">
      <Card variant="outline" title="판정 기준">
        <DescriptionList
          divided
          labelWidth="120px"
          items={[
            { label: "도보 시간", value: "직선거리 × 1.3 ÷ 분당 67m" },
            { label: "초세권", value: <Tag tone="success" size="sm">도보 3분 이내 (약 155m)</Tag> },
            { label: "세권", value: <Tag tone="accent" size="sm">도보 10분 이내 (약 515m)</Tag> },
            { label: "배달 추정권", value: <Tag tone="warning" size="sm">도보 30분 이내 (약 1.5km)</Tag> },
            { label: "N세권 기준", value: "도보 10분 이내 지점이 있는 브랜드 수" },
            { label: "묶음 세권", value: "편의점·카페는 3분, 버거·치킨·빵·슈퍼·마트·영화관은 10분" },
          ]}
        />
      </Card>

      <Card variant="outline" title="데이터와 지도">
        <DescriptionList
          divided
          labelWidth="120px"
          items={[
            { label: "지점 출처", value: "카카오맵 공개 웹 검색 결과 (부속 장소 제외)" },
            { label: "갱신 주기", value: "매주 월요일 새벽 자동 수집 및 정적 데이터 갱신" },
            { label: "폐점 처리", value: "미탐지 시 확인 필요 표시, 연속 3회 미탐지 시 제외" },
            {
              label: "지도 엔진",
              value: (
                <Text variant="body" color="primary">
                  <Link href="https://www.ncloud.com/product/applicationService/maps" target="_blank" rel="noopener noreferrer">
                    네이버 지도
                  </Link>{" "}
                  (장애 시{" "}
                  <Link href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">
                    OpenFreeMap
                  </Link>{" "}
                  대체)
                </Text>
              ),
            },
            { label: "장소 검색", value: "카카오맵 검색, OpenStreetMap Nominatim" },
            {
              label: "행정동 경계",
              value: (
                <Text variant="body" color="primary">
                  통계청{" "}
                  <Link href="https://sgis.kostat.go.kr" target="_blank" rel="noopener noreferrer">
                    SGIS
                  </Link>{" "}
                  공공누리 제1유형 (가공{" "}
                  <Link href="https://github.com/vuski/admdongkor" target="_blank" rel="noopener noreferrer">
                    vuski/admdongkor
                  </Link>
                  , CC BY 4.0, 2026-10-01 기준)
                </Text>
              ),
            },
            {
              label: "랭킹 기준",
              value: "도보 10분 반경(515m) 정육각형 구역 스팟(인접 1링 중복 제거) 및 전국 3,559개 행정동별 최고점·생활권 중앙값",
            },
            {
              label: "오픈소스",
              value: (
                <Link href="https://github.com/dokdo2013/segwon" target="_blank" rel="noopener noreferrer">
                  github.com/dokdo2013/segwon (MIT)
                </Link>
              ),
            },
          ]}
        />
      </Card>

      <Card
        variant="outline"
        title="브랜드별 수록 현황"
        trailing={
          meta ? (
            <Tag tone="neutral" size="sm">
              기준 {meta.date}
            </Tag>
          ) : undefined
        }
      >
        {error ? (
          <EmptyState tone="error" size="compact" title="목록 불러오기 실패" />
        ) : !meta ? (
          <div className="sg-loading-stack">
            <Skeleton variant="text" width="50%" />
            <Skeleton variant="rect" height={160} />
          </div>
        ) : (
          <div className="sg-panel-stack">
            <ChipGroup
              layout="scroll"
              size="sm"
              aria-label="업종 분류"
              value={[cat]}
              onValueChange={(next) => setCat(next[0] ?? "all")}
            >
              <Chip value="all" count={meta.brands.length}>
                전체
              </Chip>
              {CATEGORY_ORDER.map((c) => (
                <Chip key={c} value={c}>
                  {CATEGORY_LABELS[c]}
                </Chip>
              ))}
            </ChipGroup>

            <Table<BrandMeta>
              density="sm"
              aria-label="브랜드별 수록 수"
              rowKey="id"
              rows={rows}
              columns={[
                {
                  key: "label",
                  label: "세권",
                  render: (b) => (
                    <div className="sg-place-title">
                      <BrandAvatar id={b.id} name={b.name} size="xs" />
                      <Text variant="callout" weight="semibold">
                        {b.label}
                      </Text>
                    </div>
                  ),
                },
                { key: "name", label: "브랜드" },
                {
                  key: "category",
                  label: "분류",
                  render: (b) => CATEGORY_LABELS[b.category] ?? b.category,
                },
                {
                  key: "count",
                  label: "수록",
                  num: true,
                  render: (b) => b.count.toLocaleString("ko-KR"),
                },
                {
                  key: "ref",
                  label: "참조",
                  num: true,
                  render: (b) => (b.ref ? b.ref.toLocaleString("ko-KR") : "-"),
                },
              ]}
            />
          </div>
        )}
      </Card>
    </SubPageShell>
  );
}

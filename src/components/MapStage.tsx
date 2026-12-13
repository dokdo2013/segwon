import { Icon, IconButton, Spinner, Tag } from "@dokdo2013/hana-ui-react";

export function MapStage({
  locating,
  onZoomIn,
  onZoomOut,
  onLocate,
  onOpenRanking,
  onOpenAbout,
  mobileHeaderHeight,
  isMobile,
}: {
  locating: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onLocate: () => void;
  onOpenRanking: () => void;
  onOpenAbout: () => void;
  mobileHeaderHeight?: number;
  isMobile: boolean;
}) {
  return (
    <section
      className={isMobile ? "sg-map-stage sg-mobile-map" : "sg-map-stage"}
      aria-label="지도"
      style={
        isMobile && mobileHeaderHeight
          ? ({ "--sg-mobile-header-h": `${mobileHeaderHeight}px` } as React.CSSProperties)
          : undefined
      }
    >
      <div id="map" className="sg-map-canvas" aria-label="주변 지도" />

      <div className="sg-map-legend" aria-label="도보 반경">
        <Tag variant="overlay" tone="success" size="sm" dot>
          3분
        </Tag>
        <Tag variant="overlay" tone="accent" size="sm" dot>
          10분
        </Tag>
      </div>

      <div className="sg-map-controls">
        <div className="sg-map-control-group">
          <IconButton label="지도 확대" size="md" variant="plain" onClick={onZoomIn}>
            <Icon name="add" size="sm" />
          </IconButton>
          <IconButton label="지도 축소" size="md" variant="plain" onClick={onZoomOut}>
            <Icon name="remove" size="sm" />
          </IconButton>
        </div>

        <div className="sg-map-control-group">
          <IconButton label="내 위치" size="md" variant="plain" disabled={locating} onClick={onLocate}>
            {locating ? <Spinner size="xs" /> : <Icon name="crosshair" size="sm" />}
          </IconButton>
          <IconButton
            label="전국 랭킹"
            size="md"
            variant="plain"
            href="/ranking"
            onClick={(e) => {
              e.preventDefault();
              onOpenRanking();
            }}
          >
            <Icon name="crown" size="sm" />
          </IconButton>
          <IconButton
            label="기준과 출처"
            size="md"
            variant="plain"
            href="/about"
            onClick={(e) => {
              e.preventDefault();
              onOpenAbout();
            }}
          >
            <Icon name="info" size="sm" />
          </IconButton>
        </div>
      </div>
    </section>
  );
}

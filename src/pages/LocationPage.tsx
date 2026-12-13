import { Banner, Card, DescriptionList, Link, Text } from "@dokdo2013/hana-ui-react";
import { SubPageShell } from "./SubPageShell";

export function LocationPage() {
  return (
    <SubPageShell title="위치정보 이용 안내" subtitle="시행일 2026년 12월 7일">
      <Banner tone="info" title="기기 내부 처리">
        내 위치는 이용자 기기(브라우저) 안에서만 씁니다. 좌표를 몇세권 서버로 보내거나 저장하지 않고, 주소창에도 넣지
        않습니다.
      </Banner>

      <Card variant="outline" title="1. 제공하는 서비스와 수집 방식">
        <DescriptionList
          divided
          labelWidth="120px"
          items={[
            { label: "기능", value: "브라우저 Geolocation으로 현재 위치 주변의 브랜드별 최근접 지점과 세권 판정" },
            { label: "요금", value: "무료" },
            { label: "동의 절차", value: "최초 실행 시 안내 창 확인 후 브라우저 위치 권한 요청" },
            { label: "측정 방식", value: "브라우저와 기기 OS가 제공하는 GPS, 와이파이, 기지국 정보" },
          ]}
        />
      </Card>

      <Card variant="outline" title="2. 처리 목적과 보유 기간">
        <ul className="sg-doc-list">
          <li>
            <Text variant="body">목적: 현재 위치 주변 지점의 거리 계산과 지도 표시</Text>
          </li>
          <li>
            <Text variant="body">
              보유: 열린 화면의 메모리에만 있으며 페이지를 닫거나 다른 위치를 고르면 사라집니다. 서버나 기기 저장소에
              저장하지 않습니다.
            </Text>
          </li>
          <li>
            <Text variant="body">
              위치를 서버로 보내지 않으므로 위치정보 수집·이용·제공사실 확인자료를 따로 만들지 않습니다.
            </Text>
          </li>
        </ul>
      </Card>

      <Card variant="outline" title="3. 외부 통신과 공유">
        <ul className="sg-doc-list">
          <li>
            <Text variant="body">지도 그림을 그리기 위해 브라우저가 네이버 지도에 주변 타일을 요청합니다.</Text>
          </li>
          <li>
            <Text variant="body">
              가까운 지점 계산을 위해 몇세권 서버에서 약 5km 단위 구역 파일을 내려받으며, 파일 이름에 정확한 좌표는
              없습니다.
            </Text>
          </li>
          <li>
            <Text variant="body">
              이용자가 직접 결과 공유를 누를 때만 공유 링크에 좌표가 포함되며, 개인위치정보를 제3자에게 제공하지
              않습니다.
            </Text>
          </li>
        </ul>
      </Card>

      <Card variant="outline" title="4. 이용자 권리와 문의">
        <DescriptionList
          divided
          labelWidth="140px"
          items={[
            { label: "동의 철회", value: "브라우저 또는 기기 설정에서 언제든 위치 권한 해제 가능" },
            { label: "담당", value: "몇세권 운영자(개인)" },
            {
              label: "문의",
              value: (
                <Link href="https://github.com/dokdo2013/segwon/issues" target="_blank" rel="noopener noreferrer">
                  GitHub 이슈
                </Link>
              ),
            },
            { label: "상담 기관", value: "위치정보지원센터(02-588-0185), 개인정보침해신고센터(118)" },
          ]}
        />
      </Card>
    </SubPageShell>
  );
}

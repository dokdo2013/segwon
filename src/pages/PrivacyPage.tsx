import { Banner, Card, DescriptionList, Link, Table, Text } from "@dokdo2013/hana-ui-react";
import { useRouter } from "../router";
import { SubPageShell } from "./SubPageShell";

interface PrivacyRow {
  id: string;
  item: string;
  purpose: string;
  retention: string;
}

const PRIVACY_ROWS: PrivacyRow[] = [
  {
    id: "geo",
    item: "기기의 현재 위치(위도, 경도)",
    purpose: "내 위치 허용 시 브라우저 안에서만 거리 계산 및 표시(서버 미전송, 주소창 미기록)",
    retention: "화면을 닫으면 사라짐(미저장)",
  },
  {
    id: "pin",
    item: "지도에서 고른 지점 좌표",
    purpose: "동네 이름 조회(/api/reverse → OpenStreetMap Nominatim) 및 공유 링크 생성",
    retention: "서버 미저장",
  },
  {
    id: "query",
    item: "검색어",
    purpose: "장소 후보 조회(/api/search → 카카오맵 검색, 실패 시 Nominatim)",
    retention: "서버 미저장",
  },
  {
    id: "local",
    item: "최근 찾은 곳(최대 5개), 위치 안내 확인",
    purpose: "재검색 편의를 위해 기기 브라우저 저장소(localStorage)에만 보관",
    retention: "이용자 삭제 시까지 기기에만 보관",
  },
  {
    id: "access",
    item: "접속 기록(IP, 요청 주소, 브라우저 정보)",
    purpose: "호스팅(Cloudflare)과 지도 제공자(네이버) 통신 과정에서 자동 처리(운영자 미수집)",
    retention: "각 제공자 정책에 따름",
  },
];

export function PrivacyPage() {
  const { navigate } = useRouter();

  return (
    <SubPageShell title="개인정보처리방침" subtitle="시행일 2026년 12월 13일">
      <Banner tone="info" title="요약">
        회원가입과 로그인이 없으며 이름, 연락처 같은 개인정보를 수집하거나 저장하지 않습니다. 기기 현재 위치는 브라우저
        안에서만 쓰고 서버로 보내지 않습니다.
      </Banner>

      <Card variant="outline" title="1. 처리하는 정보와 목적">
        <div className="sg-panel-stack">
          <Table<PrivacyRow>
            density="sm"
            aria-label="처리 정보 목록"
            rowKey="id"
            rows={PRIVACY_ROWS}
            columns={[
              { key: "item", label: "정보" },
              { key: "purpose", label: "처리 목적" },
              { key: "retention", label: "보관" },
            ]}
          />
          <Text as="p" variant="callout" color="secondary">
            지점 목록은 약 5km 단위 구역 파일로 나뉘어 있어 계산 시 구역 파일만 내려받습니다. 파일 이름에 정확한 좌표는
            들어가지 않습니다.
          </Text>
        </div>
      </Card>

      <Card variant="outline" title="2. 제3자 제공과 처리 위탁">
        <div className="sg-panel-stack">
          <Text as="p" variant="body">
            운영자는 개인정보를 제3자에게 제공하거나 처리 업무를 위탁하지 않습니다. 서비스 동작을 위해 아래 외부 서비스와
            통신합니다.
          </Text>
          <DescriptionList
            divided
            labelWidth="160px"
            items={[
              { label: "Cloudflare", value: "웹 호스팅 및 정적 파일 전송(접속 기록)" },
              { label: "네이버 클라우드 플랫폼", value: "네이버 지도 타일 요청(접속 기록)" },
              { label: "카카오맵 검색 / Nominatim", value: "서버 경유 검색어 및 선택 좌표(이용자 IP 미전달)" },
            ]}
          />
        </div>
      </Card>

      <Card variant="outline" title="3. 파기와 이용자 권리">
        <ul className="sg-doc-list">
          <li>
            <Text variant="body">서버에 개인정보를 저장하지 않으므로 별도 파기 대상이 없습니다.</Text>
          </li>
          <li>
            <Text variant="body">
              기기에 남은 최근 찾은 곳은 검색창의 최근 기록 지우기 또는 브라우저 사이트 데이터 삭제로 지울 수 있습니다.
            </Text>
          </li>
          <li>
            <Text variant="body">
              위치 권한은 언제든 브라우저나 기기 설정에서 끌 수 있으며, 꺼도 지도 선택과 주소 검색은 그대로 쓸 수
              있습니다.
            </Text>
          </li>
        </ul>
      </Card>

      <Card variant="outline" title="4. 쿠키 및 아동 개인정보">
        <ul className="sg-doc-list">
          <li>
            <Text variant="body">추적·광고 쿠키와 방문 분석 도구를 쓰지 않습니다.</Text>
          </li>
          <li>
            <Text variant="body">회원가입이 없고 만 14세 미만 아동의 개인정보를 따로 수집하지 않습니다.</Text>
          </li>
          <li>
            <Text variant="body">
              개인위치정보 세부 사항은{" "}
              <Link
                href="/location"
                onClick={(e) => {
                  e.preventDefault();
                  navigate("/location");
                }}
              >
                위치정보 이용 안내
              </Link>
              를 따릅니다.
            </Text>
          </li>
        </ul>
      </Card>

      <Card variant="outline" title="5. 보호 담당과 문의">
        <DescriptionList
          divided
          labelWidth="140px"
          items={[
            { label: "담당", value: "몇세권 운영자(개인)" },
            {
              label: "연락",
              value: (
                <Link href="https://github.com/dokdo2013/segwon/issues" target="_blank" rel="noopener noreferrer">
                  GitHub 이슈
                </Link>
              ),
            },
            { label: "침해 신고", value: "개인정보침해신고센터(118), 개인정보분쟁조정위원회(1833-6972)" },
            { label: "방침 변경", value: "시행 7일 전부터 이 페이지에 고지" },
          ]}
        />
      </Card>
    </SubPageShell>
  );
}

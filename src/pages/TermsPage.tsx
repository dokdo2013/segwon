import { Card, Link, Text } from "@dokdo2013/hana-ui-react";
import { useRouter } from "../router";
import { SubPageShell } from "./SubPageShell";

export function TermsPage() {
  const { navigate } = useRouter();

  return (
    <SubPageShell title="이용약관" subtitle="시행일 2026년 12월 7일">
      <Card variant="outline" title="제1조 목적">
        <Text as="p" variant="body">
          이 약관은 몇세권(https://segwon.kr, 이하 서비스)을 이용하는 조건과 절차, 운영자와 이용자의 권리와 의무를
          정합니다.
        </Text>
      </Card>

      <Card variant="outline" title="제2조 서비스와 운영자">
        <ol className="sg-doc-list">
          <li>
            <Text variant="body">
              서비스는 개인이 운영하는 비영리 오픈소스 웹 서비스입니다. 소스 코드는{" "}
              <Link href="https://github.com/dokdo2013/segwon" target="_blank" rel="noopener noreferrer">
                github.com/dokdo2013/segwon
              </Link>
              에 MIT 라이선스로 공개되어 있습니다.
            </Text>
          </li>
          <li>
            <Text variant="body">
              지도에서 고른 위치, 검색한 장소, 기기의 현재 위치(이용자가 허용한 경우)를 기준으로 브랜드별 가장 가까운
              지점과 직선거리, 추정 도보 시간, O세권 판정을 제공합니다.
            </Text>
          </li>
          <li>
            <Text variant="body">서비스는 무료이며 회원가입, 로그인, 광고, 결제가 없습니다.</Text>
          </li>
        </ol>
      </Card>

      <Card variant="outline" title="제3조 약관의 게시와 변경">
        <ol className="sg-doc-list">
          <li>
            <Text variant="body">운영자는 이 약관을 서비스 첫 화면에서 연결되는 이 페이지에 게시합니다.</Text>
          </li>
          <li>
            <Text variant="body">
              약관을 바꾸면 시행일과 사유 및 내용을 시행 7일 전부터 이 페이지에 알립니다. 이용자에게 불리한 변경은
              30일 전부터 알립니다.
            </Text>
          </li>
          <li>
            <Text variant="body">
              바뀐 약관에 동의하지 않으면 서비스 이용을 그만두면 됩니다. 계정이 없으므로 별도 탈퇴 절차는 없습니다.
            </Text>
          </li>
        </ol>
      </Card>

      <Card variant="outline" title="제4조 정보의 성격과 책임의 한계">
        <ol className="sg-doc-list">
          <li>
            <Text variant="body">
              지점 정보는 카카오맵 공개 웹 검색 결과 등 공개 정보를 모아 정리한 것으로 실제와 다를 수 있습니다. 화면의
              데이터 기준일이 마지막 갱신일입니다.
            </Text>
          </li>
          <li>
            <Text variant="body">
              도보 시간은 직선거리에 1.3을 곱하고 분당 67m로 나눈 추정이며, 배달 추정권은 거리 기준 추정으로 실제 배달
              여부를 뜻하지 않습니다.
            </Text>
          </li>
          <li>
            <Text variant="body">
              판정은 참고용입니다. 부동산 거래나 계약 등 중요한 결정 전에 실제 정보를 직접 확인해 주세요.
            </Text>
          </li>
          <li>
            <Text variant="body">
              운영자는 고의 또는 중대한 과실이 없는 한 정보의 부정확함이나 서비스 중단으로 생긴 손해를 책임지지
              않습니다. 관련 법령이 이 제한을 허용하지 않는 경우 그 법령을 따릅니다.
            </Text>
          </li>
        </ol>
      </Card>

      <Card variant="outline" title="제5조 서비스 변경 및 중단">
        <Text as="p" variant="body">
          운영자는 지도나 검색 제공자의 정책 변경, 설비 점검, 운영 사정에 따라 서비스의 일부 또는 전부를 바꾸거나
          중단할 수 있습니다.
        </Text>
      </Card>

      <Card variant="outline" title="제6조 이용자가 지킬 일">
        <ol className="sg-doc-list">
          <li>
            <Text variant="body">자동화된 방법으로 과도한 요청을 보내 정상 운영을 방해하지 않습니다.</Text>
          </li>
          <li>
            <Text variant="body">
              브랜드명과 로고는 각 권리자의 것이며 식별 목적으로만 표시합니다. 권리자의 허락 없이 상업적으로 쓰지
              않습니다.
            </Text>
          </li>
        </ol>
      </Card>

      <Card variant="outline" title="제7조 위치정보와 개인정보">
        <Text as="p" variant="body">
          위치정보와 개인정보는{" "}
          <Link
            href="/location"
            onClick={(e) => {
              e.preventDefault();
              navigate("/location");
            }}
          >
            위치정보 이용 안내
          </Link>
          와{" "}
          <Link
            href="/privacy"
            onClick={(e) => {
              e.preventDefault();
              navigate("/privacy");
            }}
          >
            개인정보처리방침
          </Link>
          에 따릅니다.
        </Text>
      </Card>

      <Card variant="outline" title="제8조 제3자 서비스">
        <Text as="p" variant="body">
          지도는 네이버 지도(NAVER Cloud Platform Maps)를, 대체 지도는 OpenFreeMap과 OpenStreetMap을, 장소 검색은
          카카오맵 검색과 OpenStreetMap Nominatim을 씁니다. 지점을 열면 네이버 지도로 이동하며 해당 서비스 약관이
          적용됩니다.
        </Text>
      </Card>

      <Card variant="outline" title="제9조 문의와 분쟁">
        <ol className="sg-doc-list">
          <li>
            <Text variant="body">
              잘못된 지점 제보와 문의는{" "}
              <Link href="https://github.com/dokdo2013/segwon/issues" target="_blank" rel="noopener noreferrer">
                GitHub 이슈
              </Link>
              로 받습니다.
            </Text>
          </li>
          <li>
            <Text variant="body">이 약관은 대한민국 법률에 따라 해석합니다.</Text>
          </li>
        </ol>
      </Card>
    </SubPageShell>
  );
}

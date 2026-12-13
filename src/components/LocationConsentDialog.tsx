import { Button, DescriptionList, Dialog, Link } from "@dokdo2013/hana-ui-react";

export function LocationConsentDialog({
  open,
  onOpenChange,
  onConfirm,
  onNavigate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  onNavigate: (to: string) => void;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Content size="sm">
        <Dialog.Title>내 위치 사용</Dialog.Title>
        <Dialog.Body>
          <div className="sg-dialog-stack">
            <DescriptionList
              layout="stacked"
              divided
              items={[
                { label: "계산 위치", value: "이 기기 브라우저 내부에서만 처리" },
                { label: "서버 전송", value: "좌표 미전송, 주소창 미기록" },
                { label: "권한 해제", value: "브라우저 설정에서 언제든 변경" },
              ]}
            />
            <div className="sg-dialog-links">
              <Link
                href="/location"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenChange(false);
                  onNavigate("/location");
                }}
              >
                위치정보 이용 안내
              </Link>
              <Link
                href="/privacy"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenChange(false);
                  onNavigate("/privacy");
                }}
              >
                개인정보처리방침
              </Link>
            </div>
          </div>
        </Dialog.Body>
        <Dialog.Footer>
          <Dialog.Close render={<Button variant="secondary" size="md" />}>취소</Dialog.Close>
          <Button variant="primary" size="md" onClick={onConfirm}>
            사용
          </Button>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog.Root>
  );
}

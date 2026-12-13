import { Button, Card, Dialog, Icon, Text, TextField, useCopy, useToast } from "@dokdo2013/hana-ui-react";

export function ShareDialog({
  open,
  onOpenChange,
  summaryText,
  shareUrl,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  summaryText: string;
  shareUrl: string;
}) {
  const { copied, copy } = useCopy();
  const toast = useToast();
  const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  const handleCopy = async () => {
    const ok = await copy(`${summaryText}\n${shareUrl}`);
    if (ok) toast.success("링크 복사됨");
    else toast.warning("복사 실패");
  };

  const handleNativeShare = async () => {
    try {
      await navigator.share({ title: "몇세권", text: summaryText, url: shareUrl });
      onOpenChange(false);
    } catch {
      /* 취소 무시 */
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Content size="sm">
        <Dialog.Title>결과 공유</Dialog.Title>
        <Dialog.Body>
          <div className="sg-dialog-stack">
            <Card variant="inset" size="sm">
              <Text as="pre" variant="callout" color="secondary" className="sg-share-summary">
                {summaryText}
              </Text>
            </Card>
            <div className="sg-share-copy-row">
              <div className="sg-share-url-field">
                <TextField value={shareUrl} readOnly aria-label="공유 링크" size="md" />
              </div>
              <Button
                variant="primary"
                size="md"
                icon={<Icon name={copied ? "check" : "copy"} size="sm" />}
                onClick={handleCopy}
              >
                {copied ? "복사됨" : "복사"}
              </Button>
            </div>
          </div>
        </Dialog.Body>
        {canNativeShare && (
          <Dialog.Footer>
            <Button
              variant="secondary"
              block
              icon={<Icon name="share-ios" size="sm" />}
              onClick={handleNativeShare}
            >
              기기로 공유
            </Button>
          </Dialog.Footer>
        )}
      </Dialog.Content>
    </Dialog.Root>
  );
}

// A done job's receipt (B717): where it stands and Send receipt. The customer gets one only this way.
// Only for who may send it (display only; the API decides). Spec: agent-os/specs/2026-12-26-0845-owner-sends-receipt
import type { ReceiptView } from "@jovi/shared";
import { Badge, Button, DrawerNote, DrawerSection, Input } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { waitTime } from "../../ui";
import { useSendReceipt } from "../hooks/use-send-receipt";

export function ReceiptPart({
  businessId,
  jobId,
  receipt,
  timeZone,
}: {
  businessId: string;
  jobId: string;
  receipt: ReceiptView;
  timeZone: string;
}) {
  const send = useSendReceipt(businessId, jobId, receipt);
  return (
    <DrawerSection title={t("jobs.receipt.title")}>
      <div style={{ display: "grid", justifyItems: "start", gap: "var(--space-md)" }}>
        <Stand receipt={receipt} timeZone={timeZone} />
        {receipt.canSend && send.needsEmail ? (
          <div style={{ width: "100%" }}>
            <Input
              name="receiptEmail"
              type="email"
              inputMode="email"
              autoComplete="off"
              label={t("jobs.receipt.email")}
              hint={t("jobs.receipt.emailHint")}
              value={send.email}
              onChange={(event) => send.onEmail(event.target.value)}
              error={send.emailError ?? undefined}
              disabled={send.busy}
            />
          </div>
        ) : null}
        {receipt.canSend ? (
          <Button size="sm" variant="secondary" disabled={!send.canPress} onClick={send.onSend}>
            {t(receipt.state === "never" ? "jobs.receipt.send" : "jobs.receipt.sendAgain")}
          </Button>
        ) : null}
        {send.problem ? <DrawerNote role="alert">{send.problem}</DrawerNote> : null}
      </div>
    </DrawerSection>
  );
}

function Stand({ receipt, timeZone }: { receipt: ReceiptView; timeZone: string }) {
  const { to } = receipt;
  const toLine = to ? <DrawerNote>{t("jobs.receipt.to", { email: to })}</DrawerNote> : null;
  switch (receipt.state) {
    case "never":
      return to ? <DrawerNote>{t("jobs.receipt.goesTo", { email: to })}</DrawerNote> : null;
    case "onItsWay":
      return (
        <>
          <Badge tone="info">{t("jobs.receipt.onItsWay")}</Badge>
          {toLine}
        </>
      );
    case "waits":
      return (
        <>
          <Badge tone="warning">{t("jobs.panel.emails.receiptWaits")}</Badge>
          <DrawerNote>{t("priced.emailWaitsBody", waitTime(receipt.until, timeZone))}</DrawerNote>
        </>
      );
    case "failed":
      return (
        <>
          <Badge tone="error">{t("jobs.panel.emails.receiptFailed")}</Badge>
          {toLine}
        </>
      );
    case "sent":
      return (
        <>
          <Badge tone="success">{t("jobs.receipt.sent", waitTime(receipt.at, timeZone))}</Badge>
          {toLine}
        </>
      );
  }
}

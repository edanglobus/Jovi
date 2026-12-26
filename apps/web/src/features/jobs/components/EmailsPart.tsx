// A done job's receipt or review request waits for the email limit, or the receipt failed (B692). No
// button: a waiting one goes out by itself. Who can send the receipt sees it in ReceiptPart (B717) instead.
// Spec: agent-os/specs/2026-12-26-0810-receipt-email-waits
import type { JobDetail } from "@jovi/shared";
import { Badge, DrawerNote, DrawerSection } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { waitTime } from "../../ui";

export function EmailsPart({
  job,
  timeZone,
  hasReceiptPart,
}: {
  job: JobDetail;
  timeZone: string;
  /** ReceiptPart shows and says it already. */
  hasReceiptPart: boolean;
}) {
  const { reviewRequestWaitsUntil } = job;
  const { receiptWaitsUntil, receiptFailedAt } = hasReceiptPart
    ? { receiptWaitsUntil: null, receiptFailedAt: null }
    : job;
  const waits = [receiptWaitsUntil, reviewRequestWaitsUntil].filter((until) => until != null);
  // The later one, should they differ.
  const until = waits.sort().at(-1);
  if (!receiptFailedAt && until === undefined) return null;
  const line = waits.length > 1 ? "jobs.panel.emails.bothWait" : "priced.emailWaitsBody";
  return (
    <DrawerSection title={t("jobs.panel.emails.title")}>
      <div
        style={{
          display: "grid",
          justifyItems: "start",
          gap: "var(--space-sm)",
          marginBlockEnd: "var(--space-sm)",
        }}
      >
        {receiptFailedAt ? (
          <Badge tone="error">{t("jobs.panel.emails.receiptFailed")}</Badge>
        ) : null}
        {receiptWaitsUntil ? (
          <Badge tone="warning">{t("jobs.panel.emails.receiptWaits")}</Badge>
        ) : null}
        {reviewRequestWaitsUntil ? (
          <Badge tone="warning">{t("jobs.panel.emails.reviewWaits")}</Badge>
        ) : null}
      </div>
      {until ? <DrawerNote>{t(line, waitTime(until, timeZone))}</DrawerNote> : null}
    </DrawerSection>
  );
}

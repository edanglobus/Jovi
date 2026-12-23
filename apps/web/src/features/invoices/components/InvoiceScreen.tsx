import type { Invoice, JobDetail } from "@jovi/shared";
import { Badge, Button, type IconName, PageHeader } from "@jovi/ui/web";
import { type TextKey, t } from "../../../i18n";
import { AppLink } from "../../ui";
import { type InvoiceActions, useInvoiceActions } from "../hooks/use-invoice-actions";
import { type HeldInvoice, type InvoiceAction, STATUS_TONES, subtitleText } from "../invoices";
import { InvoiceCheckDialog } from "./InvoiceCheckDialog";
import { InvoiceNotices } from "./InvoiceNotices";
import { InvoicePaper } from "./InvoicePaper";
import { HistoryCard, PaymentCard } from "./InvoiceSide";

/** The loaded page: the paper beside Payment and History (Figma 309:3183). */
export function InvoiceScreen({
  businessId,
  job,
  held,
  current,
  timeZone,
  canUndo,
  online,
}: {
  businessId: string;
  job: JobDetail;
  held: HeldInvoice;
  current: Invoice;
  timeZone: string;
  canUndo: boolean;
  online: boolean;
}) {
  const view = useInvoiceActions({ businessId, job, held, current, canUndo, online });
  const { shown, newer, check } = view;
  return (
    // An email address or an item can be one long word.
    <div ref={view.root} style={{ overflowWrap: "anywhere" }}>
      <PageHeader
        eyebrow={
          <>
            <AppLink
              href="/jobs"
              style={{ color: "var(--color-text-link)", textDecoration: "none" }}
            >
              {t("nav.jobs")}
            </AppLink>
            {t("invoices.crumb", { number: job.number })}
          </>
        }
        title={t("invoices.title", { number: shown.number })}
        badge={
          <Badge tone={STATUS_TONES[shown.status]}>{t(`invoices.status.${shown.status}`)}</Badge>
        }
        subtitle={subtitleText(shown, shown.version > 1 || newer !== null, timeZone)}
        actions={<HeaderActions view={view} />}
      />
      <InvoiceNotices view={view} held={held} />
      <div
        style={{
          display: "flex",
          // Beside each other while the items keep their row, else the side cards go under.
          flexWrap: "wrap",
          alignItems: "flex-start",
          gap: "var(--space-xxl)",
        }}
      >
        <div style={{ flex: "999 1 560px", minInlineSize: 0 }}>
          <InvoicePaper invoice={shown} timeZone={timeZone} />
        </div>
        <div
          style={{
            flex: "1 1 328px",
            minInlineSize: 0,
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-xxl)",
          }}
        >
          <PaymentCard view={view} timeZone={timeZone} />
          <HistoryCard view={view} timeZone={timeZone} />
        </div>
      </div>
      {check ? <InvoiceCheckDialog check={check} /> : null}
    </div>
  );
}

type Look = { label: TextKey; icon?: IconName; isMain?: boolean };
/** Undo paid is in the Payment card. */
const HEADER: Record<Exclude<InvoiceAction, "undo">, Look> = {
  pdf: { label: "invoices.pdf", icon: "download" },
  resend: { label: "invoices.resend", icon: "message" },
  revise: { label: "invoices.revise" },
  pay: { label: "invoices.pay", icon: "check", isMain: true },
  send: { label: "invoices.send", isMain: true },
};

function HeaderActions({ view }: { view: InvoiceActions }) {
  const { shown, actions, canAct, onAction } = view;
  return actions.map((action) => {
    if (action === "undo") return null;
    const { label, icon, isMain } = HEADER[action];
    return (
      <Button
        key={action}
        variant={isMain ? "primary" : "secondary"}
        {...(icon && { icon })}
        disabled={!canAct || (action === "send" && shown.lines.length === 0)}
        onClick={onAction[action]}
      >
        {t(label)}
      </Button>
    );
  });
}

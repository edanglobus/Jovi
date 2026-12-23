import { Badge, Button, ButtonLink, DrawerSection } from "@jovi/ui/web";
import { useQuery } from "@tanstack/react-query";
import { t } from "../../../i18n";
import { AppLink, muted, text } from "../../ui";
import { invoiceQuery } from "../api";
import { fixedBy, type HeldInvoice, invoiceHref, moneyText, STATUS_TONES } from "../invoices";

const row = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "var(--space-sm) var(--space-md)",
} as const;

/**
 * The job drawer's Invoice card (B336): number, status, total and a failed email, and one link to
 * the page. Its own read, so a failure stays in the card. Only for who has `job.close` (display
 * only). Most jobs have no invoice, so nothing shows until one is there.
 */
export function InvoiceCard({ businessId, jobId }: { businessId: string; jobId: string }) {
  const held = useQuery(invoiceQuery(businessId, jobId));
  if (held.data?.current) return <Shown held={held.data} jobId={jobId} />;
  if (held.data !== undefined || !held.isError) return null;
  return (
    <DrawerSection title={t("invoices.card")}>
      <div style={row}>
        <p role="alert" style={muted}>
          {t("invoices.loadFailed")}
        </p>
        <Button variant="secondary" size="sm" onClick={() => void held.refetch()}>
          {t("ui.error.retry")}
        </Button>
      </div>
    </DrawerSection>
  );
}

function Shown({ held, jobId }: { held: HeldInvoice; jobId: string }) {
  const { current } = held;
  if (!current) return null;
  const href = invoiceHref(jobId);
  const label = t("invoices.view");
  const hasFailedEmail = current.emailFailedAt ?? fixedBy(held, current)?.emailFailedAt;
  return (
    <DrawerSection title={t("invoices.card")}>
      <div style={{ ...row, ...text("body") }}>
        <span style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
          {t("invoices.number", { number: current.number })}{" "}
          <Badge tone={STATUS_TONES[current.status]}>
            {t(`invoices.status.${current.status}`)}
          </Badge>
        </span>{" "}
        <span data-money="" style={{ fontWeight: 600 }}>
          {moneyText(current.totalCents)}
        </span>
      </div>
      {hasFailedEmail ? <Badge tone="error">{t("invoices.emailFailed")}</Badge> : null}
      <div>
        <ButtonLink
          href={href}
          variant="secondary"
          size="sm"
          render={<AppLink href={href}>{label}</AppLink>}
        >
          {label}
        </ButtonLink>
      </div>
    </DrawerSection>
  );
}

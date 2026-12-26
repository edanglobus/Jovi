import { fixedBy, type HeldInvoice, invoiceLook, type JobDetail, whyNoInvoice } from "@jovi/shared";
import { Badge, Button, ButtonLink, DrawerSection } from "@jovi/ui/web";
import { useQuery } from "@tanstack/react-query";
import { t } from "../../../i18n";
import { AppLink, centsText, muted, text } from "../../ui";
import { invoiceQuery } from "../api";
import { invoiceHref, STATUS_TONES } from "../invoices";

const row = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "var(--space-sm) var(--space-md)",
} as const;

/**
 * The job drawer's Invoice card (B336): number, status, total and a failed or waiting email, and one link to
 * the page; with no invoice yet a link to where one is made (B562). Its own read, so a failure stays
 * in the card. Only for who has `job.close` (display only).
 */
export function InvoiceCard({
  businessId,
  job,
  canSeeCustomer,
  linkBusiness,
}: {
  businessId: string;
  job: Pick<JobDetail, "id" | "status" | "customer">;
  canSeeCustomer: boolean;
  /** For the page's link (B708). */
  linkBusiness?: string | undefined;
}) {
  const jobId = job.id;
  const href = invoiceHref(jobId, linkBusiness);
  const held = useQuery(invoiceQuery(businessId, jobId));
  if (held.data?.current) return <Shown held={held.data} href={href} />;
  if (held.data) {
    return whyNoInvoice(job, canSeeCustomer) ? null : (
      <DrawerSection title={t("invoices.card")}>
        <PageLink href={href} label={t("invoices.create")} />
      </DrawerSection>
    );
  }
  // null: refused.
  if (held.data === null || !held.isError) return null;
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

function Shown({ held, href }: { held: HeldInvoice; href: string }) {
  const { current } = held;
  if (!current) return null;
  const fixed = fixedBy(held, current);
  const hasFailedEmail = current.emailFailedAt ?? fixed?.emailFailedAt;
  const hasWaitingEmail = current.emailWaitsUntil ?? fixed?.emailWaitsUntil;
  return (
    <DrawerSection title={t("invoices.card")}>
      <div style={{ ...row, ...text("body") }}>
        <span style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
          {t("invoices.number", { number: current.number })}{" "}
          <Badge tone={STATUS_TONES[invoiceLook(current)]}>
            {t(`invoices.status.${invoiceLook(current)}`)}
          </Badge>
        </span>{" "}
        <span data-money="" style={{ fontWeight: 600 }}>
          {centsText(current.totalCents)}
        </span>
      </div>
      {hasFailedEmail ? <Badge tone="error">{t("invoices.emailFailed")}</Badge> : null}
      {hasWaitingEmail ? <Badge tone="warning">{t("priced.emailWaits")}</Badge> : null}
      <PageLink href={href} label={t("invoices.view")} />
    </DrawerSection>
  );
}

function PageLink({ href, label }: { href: string; label: string }) {
  return (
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
  );
}

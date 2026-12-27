import { fixedBy, type HeldInvoice, invoiceLook, type JobDetail, whyNoInvoice } from "@jovi/shared";
import { Badge, Button, ButtonLink, DrawerPaper } from "@jovi/ui/web";
import { useQuery } from "@tanstack/react-query";
import { t } from "../../../i18n";
import { AppLink, centsText, muted, text } from "../../ui";
import { invoiceQuery } from "../api";
import { invoiceHref, STATUS_TONES } from "../invoices";

/**
 * The invoice in the job drawer (B336): number, status, total and a failed or waiting email, and one link to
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
      <DrawerPaper title={t("invoices.card")} isNew>
        <PageLink href={href} label={t("invoices.create")} />
      </DrawerPaper>
    );
  }
  // null: refused.
  if (held.data === null || !held.isError) return null;
  return (
    <DrawerPaper title={t("invoices.card")}>
      <p role="alert" style={muted}>
        {t("invoices.loadFailed")}
      </p>
      <Button variant="secondary" size="sm" onClick={() => void held.refetch()}>
        {t("ui.error.retry")}
      </Button>
    </DrawerPaper>
  );
}

function Shown({ held, href }: { held: HeldInvoice; href: string }) {
  const { current } = held;
  if (!current) return null;
  const fixed = fixedBy(held, current);
  const hasFailedEmail = current.emailFailedAt ?? fixed?.emailFailedAt;
  const hasWaitingEmail = current.emailWaitsUntil ?? fixed?.emailWaitsUntil;
  return (
    <DrawerPaper title={t("invoices.card")}>
      <span
        style={{
          ...text("body"),
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: "var(--space-sm)",
        }}
      >
        {t("invoices.title", { number: current.number })}{" "}
        <Badge tone={STATUS_TONES[invoiceLook(current)]}>
          {t(`invoices.status.${invoiceLook(current)}`)}
        </Badge>{" "}
        <span data-money="" style={{ fontWeight: 600 }}>
          {centsText(current.totalCents)}
        </span>
        {hasFailedEmail ? <Badge tone="error">{t("invoices.emailFailed")}</Badge> : null}
        {hasWaitingEmail ? <Badge tone="warning">{t("priced.emailWaits")}</Badge> : null}
      </span>
      <PageLink href={href} label={t("invoices.view")} />
    </DrawerPaper>
  );
}

function PageLink({ href, label }: { href: string; label: string }) {
  return (
    <ButtonLink
      href={href}
      variant="secondary"
      size="sm"
      render={<AppLink href={href}>{label}</AppLink>}
    >
      {label}
    </ButtonLink>
  );
}

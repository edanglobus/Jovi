import type { HeldEstimate } from "@jovi/shared";
import {
  countingEstimate,
  emailMark,
  estimateNumberText,
  isJobOpen,
  type JobStatus,
  markedEstimate,
} from "@jovi/shared";
import { Badge, Button, ButtonLink, DrawerPaper } from "@jovi/ui/web";
import { useQuery } from "@tanstack/react-query";
import { t } from "../../../i18n";
import { AppLink, centsText, muted, text } from "../../ui";
import { estimateQuery } from "../api";
import { estimateHref, STATUS_TONES } from "../estimates";

/**
 * The estimate in the job drawer (B334): number, status, total and what is wrong with its email
 * (B532), and one link to the page. Its
 * own read, so a failure stays in the card. Shown only to who has `job.close` (display only).
 */
export function EstimateCard({
  businessId,
  jobId,
  status,
  linkBusiness,
}: {
  businessId: string;
  jobId: string;
  status: JobStatus;
  /** For the page's link (B708). */
  linkBusiness?: string | undefined;
}) {
  const held = useQuery(estimateQuery(businessId, jobId));
  // null: refused. A closed job with none has nothing to show or make.
  if (held.data === null) return null;
  if (!isJobOpen(status) && !held.data?.newest && !held.isError) return null;
  return (
    <CardBody
      held={held.data}
      failed={held.isError}
      href={estimateHref(jobId, linkBusiness)}
      canEdit={isJobOpen(status)}
      onRetry={() => void held.refetch()}
    />
  );
}

function CardBody({
  held,
  failed,
  href,
  canEdit,
  onRetry,
}: {
  held: HeldEstimate | undefined;
  failed: boolean;
  href: string;
  canEdit: boolean;
  onRetry: () => void;
}) {
  if (!held && failed) {
    return (
      <DrawerPaper title={t("estimates.card")}>
        <p role="alert" style={muted}>
          {t("estimates.cardFailed")}
        </p>
        <Button variant="secondary" size="sm" onClick={onRetry}>
          {t("ui.error.retry")}
        </Button>
      </DrawerPaper>
    );
  }
  if (!held) {
    return (
      <DrawerPaper title={t("estimates.card")}>
        <p role="status" style={muted}>
          {t("ui.loading")}
        </p>
      </DrawerPaper>
    );
  }
  const estimate = countingEstimate(held);
  if (!estimate)
    return (
      <DrawerPaper title={t("estimates.card")} isNew>
        <PageLink href={href} label={t("estimates.create")} />
      </DrawerPaper>
    );
  const label = t(estimate.status === "draft" && canEdit ? "estimates.edit" : "estimates.view");
  const mark = emailMark(markedEstimate(held));
  return (
    <DrawerPaper title={t("estimates.card")}>
      <span
        style={{
          ...text("body"),
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: "var(--space-sm)",
        }}
      >
        {t("estimates.title", { number: estimateNumberText(estimate) })}{" "}
        <Badge tone={STATUS_TONES[estimate.status]}>
          {t(`estimates.status.${estimate.status}`)}
        </Badge>{" "}
        <span data-money="" style={{ fontWeight: 600 }}>
          {centsText(estimate.totalCents)}
        </span>
        {mark === "failed" ? <Badge tone="error">{t("estimates.emailFailed")}</Badge> : null}
        {mark === "waiting" ? <Badge tone="warning">{t("priced.emailWaits")}</Badge> : null}
        {mark === "changed" ? (
          <Badge tone="warning">{t("estimates.emailChangedShort")}</Badge>
        ) : null}
      </span>
      <PageLink href={href} label={label} />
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

import type { JobStatus } from "@jovi/shared";
import { Badge, Button, ButtonLink } from "@jovi/ui/web";
import { useQuery } from "@tanstack/react-query";
import { t } from "../../../i18n";
import { AppLink, drawerCard, drawerCardTitle, muted, text } from "../../ui";
import { estimateQuery } from "../api";
import {
  countingEstimate,
  estimateHref,
  type HeldEstimate,
  isJobOpen,
  moneyText,
  numberText,
  STATUS_TONES,
} from "../estimates";

const row = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "var(--space-sm) var(--space-md)",
} as const;

/**
 * The job drawer's Estimate card (B334): number, status and total, and one link to the page. Its
 * own read, so a failure stays in the card. Shown only to who has `job.close` (display only).
 */
export function EstimateCard({
  businessId,
  jobId,
  status,
}: {
  businessId: string;
  jobId: string;
  status: JobStatus;
}) {
  const held = useQuery(estimateQuery(businessId, jobId));
  // null: refused. A closed job with none has nothing to show or make.
  if (held.data === null) return null;
  if (!isJobOpen(status) && !held.data?.newest && !held.isError) return null;
  return (
    <section style={drawerCard}>
      <h3 style={drawerCardTitle}>{t("estimates.card")}</h3>
      <CardBody
        held={held.data}
        failed={held.isError}
        jobId={jobId}
        canEdit={isJobOpen(status)}
        onRetry={() => void held.refetch()}
      />
    </section>
  );
}

function CardBody({
  held,
  failed,
  jobId,
  canEdit,
  onRetry,
}: {
  held: HeldEstimate | undefined;
  failed: boolean;
  jobId: string;
  canEdit: boolean;
  onRetry: () => void;
}) {
  if (!held && failed) {
    return (
      <div style={row}>
        <p role="alert" style={muted}>
          {t("estimates.cardFailed")}
        </p>
        <Button variant="secondary" size="sm" onClick={onRetry}>
          {t("ui.error.retry")}
        </Button>
      </div>
    );
  }
  if (!held) {
    return (
      <p role="status" style={muted}>
        {t("ui.loading")}
      </p>
    );
  }
  const estimate = countingEstimate(held);
  const label = estimate
    ? t(estimate.status === "draft" && canEdit ? "estimates.edit" : "estimates.view")
    : t("estimates.create");
  const href = estimateHref(jobId);
  return (
    <>
      {estimate ? (
        <div style={{ ...row, ...text("body") }}>
          <span style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
            {numberText(estimate)}{" "}
            <Badge tone={STATUS_TONES[estimate.status]}>
              {t(`estimates.status.${estimate.status}`)}
            </Badge>
          </span>{" "}
          <span data-money="" style={{ fontWeight: 600 }}>
            {moneyText(estimate.totalCents)}
          </span>
        </div>
      ) : null}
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
    </>
  );
}

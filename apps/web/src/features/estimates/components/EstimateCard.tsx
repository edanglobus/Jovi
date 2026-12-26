import type { HeldEstimate } from "@jovi/shared";
import {
  countingEstimate,
  emailMark,
  estimateNumberText,
  isJobOpen,
  type JobStatus,
  markedEstimate,
} from "@jovi/shared";
import { Badge, Button, ButtonLink, DrawerSection } from "@jovi/ui/web";
import { useQuery } from "@tanstack/react-query";
import { t } from "../../../i18n";
import { AppLink, centsText, muted, text } from "../../ui";
import { estimateQuery } from "../api";
import { estimateHref, STATUS_TONES } from "../estimates";

const row = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "var(--space-sm) var(--space-md)",
} as const;

/**
 * The job drawer's Estimate card (B334): number, status, total and what is wrong with its email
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
    <DrawerSection title={t("estimates.card")}>
      <CardBody
        held={held.data}
        failed={held.isError}
        href={estimateHref(jobId, linkBusiness)}
        canEdit={isJobOpen(status)}
        onRetry={() => void held.refetch()}
      />
    </DrawerSection>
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
  const mark = emailMark(markedEstimate(held));
  return (
    <>
      {estimate ? (
        <div style={{ ...row, ...text("body") }}>
          <span style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
            {estimateNumberText(estimate)}{" "}
            <Badge tone={STATUS_TONES[estimate.status]}>
              {t(`estimates.status.${estimate.status}`)}
            </Badge>
          </span>{" "}
          <span data-money="" style={{ fontWeight: 600 }}>
            {centsText(estimate.totalCents)}
          </span>
        </div>
      ) : null}
      {mark === "failed" ? <Badge tone="error">{t("estimates.emailFailed")}</Badge> : null}
      {mark === "waiting" ? <Badge tone="warning">{t("priced.emailWaits")}</Badge> : null}
      {mark === "changed" ? <Badge tone="warning">{t("estimates.emailChangedShort")}</Badge> : null}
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

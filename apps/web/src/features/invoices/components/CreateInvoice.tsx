import type { JobDetail } from "@jovi/shared";
import { Button, PageHeader } from "@jovi/ui/web";
import { type TextKey, t } from "../../../i18n";
import { Banner, EmptyState } from "../../ui";
import { useCreateInvoice } from "../hooks/use-create-invoice";
import { JobCrumb } from "./JobCrumb";

/** Why this job can have no invoice; null when it can. Display only: the API decides. */
function whyNot(job: JobDetail, canSeeCustomer: boolean): TextKey | null {
  if (job.status === "canceled") return "invoices.create.canceled";
  // Without customer.view the job never says who it is for.
  return canSeeCustomer && job.customer === null ? "invoices.create.erased" : null;
}

/** The page of a job with no invoice yet (B562). Looking makes nothing: its number is used at once. */
export function CreateInvoice({
  businessId,
  job,
  canSeeCustomer,
  online,
  onArrive,
}: {
  businessId: string;
  job: JobDetail;
  canSeeCustomer: boolean;
  online: boolean;
  onArrive: (line: string | null) => void;
}) {
  const { root, busy, notice, onCreate } = useCreateInvoice({
    businessId,
    jobId: job.id,
    online,
    onArrive,
  });
  const canPress = online && !busy;
  const reason = whyNot(job, canSeeCustomer);
  return (
    <div ref={root}>
      <PageHeader
        eyebrow={<JobCrumb number={job.number} />}
        title={t("invoices.card")}
        subtitle={[job.customer?.name, job.jobType.name].filter(Boolean).join(" · ")}
      />
      {notice?.kind === "failed" ? (
        <Banner
          type="error"
          title={t("invoices.failed")}
          body=""
          action={{ label: t("ui.error.retry"), onPress: notice.onRetry, disabled: !canPress }}
        />
      ) : null}
      {notice?.kind === "refused" ? <Banner type="warning" title={notice.line} body="" /> : null}
      <EmptyState
        icon="briefcase"
        title={t("invoices.none")}
        body={t(reason ?? "invoices.create.startsWith")}
      />
      {reason === null ? (
        <div style={{ display: "flex", justifyContent: "center" }}>
          <Button disabled={!canPress} onClick={onCreate}>
            {t("invoices.create")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

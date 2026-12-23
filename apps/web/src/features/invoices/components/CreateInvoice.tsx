import type { JobDetail } from "@jovi/shared";
import { Button, PageHeader } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { Banner, EmptyState } from "../../ui";
import { useCreateInvoice } from "../hooks/use-create-invoice";
import { whyNoInvoice } from "../invoices";
import { JobCrumb } from "./JobCrumb";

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
  const reason = whyNoInvoice(job, canSeeCustomer);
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

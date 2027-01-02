import { type JobDetail, whyNoInvoice } from "@jovi/shared";
import { Button, EmptyState } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { objects } from "../../brand";
import { Banner, JobBreadcrumb, PageHeader } from "../../ui";
import { useCreateInvoice } from "../hooks/use-create-invoice";
import type { Arrived } from "../invoices";
import { NoticeLine } from "./NoticeLine";

/** The page of a job with no invoice yet (B562). Looking makes nothing: its number is used at once. */
export function CreateInvoice({
  businessId,
  job,
  canSeeCustomer,
  online,
  arrived,
  onArrive,
}: {
  businessId: string;
  job: JobDetail;
  canSeeCustomer: boolean;
  online: boolean;
  arrived: Arrived | null;
  onArrive: (arrived: Arrived | null) => void;
}) {
  const { root, busy, notice, onCreate } = useCreateInvoice({
    businessId,
    jobId: job.id,
    online,
    arrived,
    onArrive,
  });
  const canPress = online && !busy;
  const reason = whyNoInvoice(job, canSeeCustomer);
  return (
    <div ref={root}>
      <PageHeader
        eyebrow={<JobBreadcrumb job={job} here={t("invoices.card")} />}
        title={t("invoices.card")}
        subtitle={[job.customer?.name, job.jobType.name].filter(Boolean).join(", ")}
      />
      {notice?.kind === "failed" ? (
        <Banner
          type="error"
          title={t("invoices.failed")}
          body=""
          action={{ label: t("ui.error.retry"), onPress: notice.onRetry, disabled: !canPress }}
        />
      ) : null}
      {notice && notice.kind !== "failed" ? <NoticeLine notice={notice} /> : null}
      <EmptyState
        icon="briefcase"
        title={t("invoices.none")}
        body={t(`invoices.create.${reason ?? "startsWith"}`)}
        object={objects.money}
      >
        {reason === null ? (
          <Button
            disabled={!canPress}
            loading={busy}
            loadingLabel={t("working.creating")}
            onClick={onCreate}
          >
            {t("invoices.create")}
          </Button>
        ) : null}
      </EmptyState>
    </div>
  );
}

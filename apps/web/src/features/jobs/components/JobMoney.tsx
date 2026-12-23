// Money in the job panel (B374, design/v4/side-panel): a done job's saved split as the API sent it
// (B240), an open job's price and tech share (B296), or only the payment when the split is not theirs.
import type { JobDetail, JobListItem } from "@jovi/shared";
import {
  Button,
  DrawerAmount,
  DrawerFacts,
  DrawerLines,
  DrawerNote,
  DrawerSection,
} from "@jovi/ui/web";
import { t } from "../../../i18n";
import { doneMoney } from "../correction";
import type { CorrectionPreviewView, CorrectionView } from "../hooks/use-correction";
import type { ShareView } from "../hooks/use-job-share";
import { shortDateTime, totalText } from "../jobs";
import { priceText } from "../share";
import { ShareChangeCard, shareFact } from "./ShareCards";

/** The amount, method and closed time of a done job, with no split. */
function Payment({ job, timeZone }: { job: JobListItem; timeZone: string }) {
  return (
    <DrawerSection
      title={t("jobs.money.title")}
      aside={job.paymentMethod ? t(`jobs.payment.${job.paymentMethod}`) : undefined}
    >
      <DrawerAmount>{totalText(job)}</DrawerAmount>
      {job.closedAt ? (
        <DrawerNote>
          {t("jobs.drawer.closed", { time: shortDateTime(job.closedAt, timeZone) })}
        </DrawerNote>
      ) : null}
    </DrawerSection>
  );
}

function DoneMoney({ job, preview }: { job: JobListItem; preview: CorrectionPreviewView }) {
  const money = preview.state === "ready" ? doneMoney(job, preview.preview) : null;
  return (
    <DrawerSection title={t("jobs.money.title")} aside={money?.who}>
      {preview.state === "loading" ? (
        <DrawerNote role="status">{t("jobs.money.loading")}</DrawerNote>
      ) : null}
      {preview.state === "error" ? (
        <DrawerNote
          role="alert"
          action={
            <Button variant="secondary" size="sm" onClick={preview.onRetry}>
              {t("ui.error.retry")}
            </Button>
          }
        >
          {t("jobs.money.error")}
        </DrawerNote>
      ) : null}
      {money ? (
        <>
          <DrawerAmount>{money.amount}</DrawerAmount>
          <DrawerLines items={money.lines} />
        </>
      ) : null}
    </DrawerSection>
  );
}

export function JobMoney({
  job,
  detail,
  correction,
  share,
  timeZone,
}: {
  job: JobListItem;
  detail: JobDetail;
  correction: CorrectionView;
  share: ShareView | undefined;
  timeZone: string;
}) {
  if (correction.shown) return <DoneMoney job={job} preview={correction.preview} />;
  if (job.status === "done") return <Payment job={job} timeZone={timeZone} />;
  if (!share?.row) return null;
  const price = priceText(detail.quotedPriceCents, detail.jobType);
  const label = detail.quotedPriceCents === null ? "jobs.share.priceRange" : "jobs.share.quote";
  return (
    <DrawerSection title={t("jobs.money.title")} aside={t("jobs.share.sub")}>
      <DrawerFacts
        items={[
          ...(price === null ? [] : [{ label: t(label), value: price }]),
          shareFact(share.row, share.change ? null : share.onChange),
        ]}
      />
      {share.change ? <ShareChangeCard change={share.change} /> : null}
    </DrawerSection>
  );
}

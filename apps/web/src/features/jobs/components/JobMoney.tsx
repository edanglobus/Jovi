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
import { useEffect, useRef } from "react";
import { t } from "../../../i18n";
import { doneMoney } from "../correction";
import type { CorrectionPreviewView, CorrectionView } from "../hooks/use-correction";
import type { ShareRowView, ShareView } from "../hooks/use-job-share";
import { shortDateTime, totalText } from "../jobs";
import { priceText, rateText } from "../share";
import { ShareChangeCard, shareFact } from "./ShareCards";

/** The amount, method and closed time of a done job, with no split. */
function Payment({
  job,
  detail,
  timeZone,
}: {
  job: JobListItem;
  detail: JobDetail;
  timeZone: string;
}) {
  const rate = detail.taxBasisPoints ? rateText(detail.taxBasisPoints) : null;
  return (
    <DrawerSection
      title={t("jobs.money.title")}
      aside={job.paymentMethod ? t(`jobs.payment.${job.paymentMethod}`) : undefined}
    >
      <DrawerAmount>{totalText(job)}</DrawerAmount>
      {rate ? <DrawerNote>{t("jobs.money.taxOnTop", { rate })}</DrawerNote> : null}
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
  if (job.status === "done") return <Payment job={job} detail={detail} timeZone={timeZone} />;
  return share?.row ? <OpenMoney detail={detail} share={share} row={share.row} /> : null;
}

/** The focus goes back to Change once its form closes, unless the owner has moved on by then. */
function useBackToChange(isOpen: boolean) {
  const change = useRef<HTMLSpanElement>(null);
  const wasOpen = useRef(isOpen);
  useEffect(() => {
    const button = change.current?.querySelector("button");
    // The focused button went with the form, so the focus is on what is around Change.
    if (wasOpen.current && !isOpen && button && document.activeElement?.contains(button)) {
      button.focus();
    }
    wasOpen.current = isOpen;
  }, [isOpen]);
  return change;
}

/** The price and the tech share of a job not closed yet (B296). */
function OpenMoney({
  detail,
  share,
  row,
}: {
  detail: JobDetail;
  share: ShareView;
  row: ShareRowView;
}) {
  const change = useBackToChange(share.change !== null);
  const price = priceText(detail.quotedPriceCents, detail.jobType);
  const rate = rateText(detail.taxBasisPoints);
  const label = detail.quotedPriceCents === null ? "jobs.share.priceRange" : "jobs.share.quote";
  return (
    <DrawerSection title={t("jobs.money.title")} aside={t("jobs.share.sub")}>
      <DrawerFacts
        items={[
          ...(price === null ? [] : [{ label: t(label), value: price }]),
          ...(rate === null ? [] : [{ label: t("priced.tax"), value: rate }]),
          shareFact(row, share.change ? null : share.onChange, change),
        ]}
      />
      {share.change ? <ShareChangeCard change={share.change} /> : null}
    </DrawerSection>
  );
}

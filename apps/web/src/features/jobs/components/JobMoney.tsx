// Money in the job panel (B374, design/v4/side-panel): a done job's saved split as the API sent it
// (B240), an open job's price and tech share (B296), or only the payment when the split is not theirs.
import {
  type ClosedJobMoney,
  closedJobMoney,
  type JobDetail,
  type JobListItem,
  type JobMoney as JobMoneyRead,
  type NotPaid,
} from "@jovi/shared";
import {
  Button,
  DrawerAmount,
  DrawerFacts,
  type DrawerLine,
  DrawerLines,
  DrawerNote,
  DrawerSection,
} from "@jovi/ui/web";
import { t } from "../../../i18n";
import { centsText, priceAndTax } from "../../ui";
import { doneMoney, paidWithTax } from "../correction";
import type { CorrectionPreviewView, CorrectionView } from "../hooks/use-correction";
import { useFocusWhenShown } from "../hooks/use-focus-when-shown";
import type { ShareRowView, ShareView } from "../hooks/use-job-share";
import { shortDateTime, techFirstName } from "../jobs";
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
  const paid = paidWithTax(job, detail.taxBasisPoints, detail.quotedPriceCents);
  return (
    <DrawerSection
      title={t("jobs.money.title")}
      aside={job.paymentMethod ? t(`jobs.payment.${job.paymentMethod}`) : undefined}
    >
      <DrawerAmount note={paid.told}>{paid.amount}</DrawerAmount>
      {paid.lines.length > 0 ? <DrawerLines items={paid.lines} /> : null}
      {job.closedAt ? (
        <DrawerNote>
          {t("jobs.drawer.closed", { time: shortDateTime(job.closedAt, timeZone) })}
        </DrawerNote>
      ) : null}
    </DrawerSection>
  );
}

/** Closed as not paid (B933): what the customer owes. There is no split until it is paid. */
function Owed({
  job,
  detail,
  notPaid,
  me,
  timeZone,
}: {
  job: JobListItem;
  detail: JobDetail;
  notPaid: NotPaid;
  me: string | null;
  timeZone: string;
}) {
  const { amountCents, taxBasisPoints, taxCents, totalCents } = notPaid;
  // An owner's own job has no split, and nobody reads their own name.
  const name = detail.techId === me ? null : techFirstName(detail);
  return (
    <DrawerSection title={t("jobs.money.title")} aside={t("jobs.list.notPaid")}>
      <DrawerAmount>
        {totalCents === null ? t("jobs.money.noPrice") : centsText(totalCents)}
      </DrawerAmount>
      {amountCents !== null && taxCents ? (
        <DrawerLines items={[...priceAndTax({ amountCents, taxBasisPoints, taxCents })]} />
      ) : null}
      {name ? <DrawerNote>{t("jobs.close.shareLater", { name })}</DrawerNote> : null}
      {job.closedAt ? (
        <DrawerNote>
          {t("jobs.drawer.closed", { time: shortDateTime(job.closedAt, timeZone) })}
        </DrawerNote>
      ) : null}
    </DrawerSection>
  );
}

const linesOf = (rows: ClosedJobMoney["paid"]): DrawerLine[] =>
  rows.map(({ key, label, value, isTotal }) => ({
    key,
    label,
    value,
    ...(isTotal && { tone: "strong" as const }),
  }));

function DoneMoney({
  job,
  toldCents,
  preview,
  lined,
}: {
  job: JobListItem;
  /** With a service fee or a part price (B1011): what the customer paid, and how it splits. */
  lined: ClosedJobMoney | null;
  toldCents: number | null;
  preview: CorrectionPreviewView;
}) {
  const money = preview.state === "ready" ? doneMoney(job, preview.preview, toldCents) : null;
  return (
    <>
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
            <DrawerAmount note={money.told}>{money.amount}</DrawerAmount>
            <DrawerLines items={lined ? linesOf(lined.paid) : money.lines} />
          </>
        ) : null}
      </DrawerSection>
      {money && lined ? (
        <DrawerSection title={t("jobPage.split.title")}>
          <DrawerLines items={linesOf(lined.split)} />
          {lined.note ? <DrawerNote>{lined.note}</DrawerNote> : null}
        </DrawerSection>
      ) : null}
    </>
  );
}

/** Only of the amount that shows: after a correction one of the two reads comes first. */
function linedMoney(
  { jobType, customer }: JobDetail,
  preview: CorrectionPreviewView,
  saved: JobMoneyRead | null,
): ClosedJobMoney | null {
  if (preview.state !== "ready" || saved?.amountCents !== preview.preview.now.amountCents)
    return null;
  return closedJobMoney(saved, { jobName: jobType.name, customerName: customer?.name ?? null }, t);
}

export function JobMoney({
  job,
  detail,
  me,
  correction,
  share,
  timeZone,
  saved,
}: {
  job: JobListItem;
  detail: JobDetail;
  /** The done job's saved money, with the customer's lines (B1011). */
  saved: JobMoneyRead | null | undefined;
  /** The person who looks. */
  me: string | null;
  correction: CorrectionView;
  share: ShareView | undefined;
  timeZone: string;
}) {
  if (detail.notPaid) {
    return <Owed job={job} detail={detail} notPaid={detail.notPaid} {...{ me, timeZone }} />;
  }
  if (correction.shown)
    return (
      <DoneMoney
        job={job}
        toldCents={detail.quotedPriceCents}
        preview={correction.preview}
        lined={linedMoney(detail, correction.preview, saved ?? null)}
      />
    );
  if (job.status === "done") return <Payment job={job} detail={detail} timeZone={timeZone} />;
  return share?.row ? <OpenMoney detail={detail} share={share} row={share.row} /> : null;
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
  const change = useFocusWhenShown(share.change === null);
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

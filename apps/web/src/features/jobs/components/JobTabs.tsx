// The job in the side panel, in the new look (B905, design/v4/servlex-look/14-web.webp): Job, Money, Parts and
// photos, and History. What it reads and does is the panel's own (`useJobPanel`), as in the look of today;
// the two stand side by side until B920.
import {
  dayMoneyText,
  isJobOpen,
  type JobDetail,
  type JobListItem,
  jobHistoryEvents,
  jobLine,
  jobStepTimes,
  openJobMoney,
  type ReceiptView,
  receiptView,
  TECH_SHARE_ROW,
} from "@jovi/shared";
import {
  DrawerFacts,
  DrawerHistory,
  DrawerNote,
  DrawerSection,
  type DrawerTabsProps,
  RowButton,
  StepLine,
} from "@jovi/ui/web";
import { t } from "../../../i18n";
import type { PanelTech } from "../assign";
import { useFocusWhenShown } from "../hooks/use-focus-when-shown";
import { leadFacts, priceFact, taxFact, zoneOf } from "../look";
import { priceText } from "../share";
import { ClosePhotoCard } from "./ClosePhotoCard";
import { EmailsPart } from "./EmailsPart";
import { JobDetails } from "./JobDetails";
import { JobMoney } from "./JobMoney";
import { JobTech } from "./JobTech";
import type { JobDrawerProps } from "./job-drawer-props";
import { NextTimePart } from "./NextTimePart";
import { ReceiptPart } from "./ReceiptPart";
import { ShareChangeCard, shareFact } from "./ShareCards";
import { ThanksPart } from "./ThanksPart";

type Props = Omit<JobDrawerProps, "detail"> & {
  /** The row of the page. */
  row: JobListItem;
  job: JobDetail;
  techs: PanelTech[];
  sending: boolean;
  now: Date;
};

export const JOB_TABS = ["job", "money", "parts", "history"] as const;
export type JobTab = (typeof JOB_TABS)[number];

export function jobTabs(props: Props): DrawerTabsProps["items"] {
  const { job, timeZone, now } = props;
  return [
    { value: "job", label: t("jobPage.tab.job"), content: <JobTabPart {...props} /> },
    { value: "money", label: t("jobPage.tab.money"), content: <MoneyPart {...props} /> },
    { value: "parts", label: t("jobPage.tab.parts"), content: <PartsPart {...props} /> },
    {
      value: "history",
      label: t("jobPage.tab.history"),
      content: (
        <DrawerSection>
          <DrawerHistory events={jobHistoryEvents(job, zoneOf(job, timeZone, now), t)} />
        </DrawerSection>
      ),
    },
  ] satisfies { value: JobTab; label: string; content: unknown }[];
}

function JobTabPart(props: Props) {
  const { job, timeZone, now, choose, techs, sending, receiptOf, userId = null } = props;
  const zone = zoneOf(job, timeZone, now);
  const line = jobLine(job.status, jobStepTimes(job.timeline), zone, t);
  const move = choose?.move;
  const change = useFocusWhenShown(!(choose?.shown && move));
  const techEnd =
    move && !choose.shown ? (
      <span ref={change}>
        <RowButton onClick={move.onChange}>{t("jobs.tech.change")}</RowButton>
      </span>
    ) : undefined;
  return (
    <>
      {choose?.shown ? <JobTech job={job} me={userId} {...{ choose, techs, sending }} /> : null}
      {line ? (
        <DrawerSection isBare>
          <StepLine {...line} />
        </DrawerSection>
      ) : null}
      <JobDetails
        key={`details ${job.id}`}
        job={job}
        lead={leadFacts(job, { me: userId, timeZone, now, techEnd })}
        {...{ timeZone, now, isFromCustomer: props.isFromCustomer ?? false }}
      />
      <BeforeYouGoIn {...props} />
      {job.nextTimeNote && receiptOf ? (
        <NextTimePart
          key={job.nextTimeNote.id}
          {...receiptOf}
          jobId={job.id}
          note={job.nextTimeNote}
          timeZone={timeZone}
        />
      ) : null}
      <ThanksPart
        key={`thanks ${job.id}`}
        businessId={receiptOf?.businessId}
        job={job}
        timeZone={timeZone}
      />
    </>
  );
}

/** What the customer said about the place. Without the customer it is not theirs to see, nor to add. */
function BeforeYouGoIn({ job, edit }: Props) {
  if (!job.customer) return null;
  const { notes } = job.customer;
  const canEdit = edit?.shown(job.status) ?? false;
  if (!notes && !canEdit) return null;
  return (
    <DrawerSection
      title={t("jobPage.before")}
      aside={
        canEdit ? (
          <RowButton
            icon={notes ? "pencil" : "plus"}
            onClick={() => edit?.onOpen()}
            aria-label={t(notes ? "jobPage.editNote" : "jobPage.addNote")}
          >
            {t(notes ? "jobPage.edit" : "jobPage.add")}
          </RowButton>
        ) : undefined
      }
    >
      {notes ? (
        <span style={{ whiteSpace: "pre-line" }}>{notes}</span>
      ) : (
        <DrawerNote>{t("jobPage.noNote")}</DrawerNote>
      )}
    </DrawerSection>
  );
}

function MoneyPart(props: Props) {
  const { row, job, correction, share, timeZone, documents, receiptOf, now } = props;
  const isOpen = isJobOpen(job.status);
  const receipt: ReceiptView | null = receiptOf ? receiptView(job, receiptOf.actions, now) : null;
  return (
    <>
      {isOpen ? (
        <OpenMoney job={job} share={share} isMine={isOwnJob(props)} />
      ) : job.status === "canceled" ? (
        <DrawerSection>
          <DrawerFacts items={[priceFact(job)]} />
        </DrawerSection>
      ) : (
        <JobMoney
          job={row}
          detail={job}
          me={props.userId ?? null}
          saved={props.savedMoney}
          {...{ correction, share, timeZone }}
        />
      )}
      {receipt && receiptOf ? (
        <ReceiptPart
          key={`receipt ${job.id}`}
          businessId={receiptOf.businessId}
          jobId={job.id}
          {...{ receipt, timeZone }}
        />
      ) : null}
      <EmailsPart job={job} timeZone={timeZone} hasReceiptPart={receipt !== null} />
      {documents?.(job)}
    </>
  );
}

const isOwnJob = ({ job, userId = null }: Pick<Props, "job" | "userId">) =>
  job.techId !== null && job.techId === userId;

function OpenMoney({
  job,
  share,
  isMine,
}: {
  job: JobDetail;
  share: Props["share"];
  isMine: boolean;
}) {
  const change = useFocusWhenShown(!share?.change);
  const row = share?.row ?? null;
  const tax = taxFact(job);
  const { rows, note } = openJobMoney(
    {
      quotedPriceCents: job.quotedPriceCents,
      tax: tax && { key: "tax", ...tax },
      share: row?.state === "ready" ? row.preview : null,
      holder:
        row?.state === "ready" ? "tech" : row?.state === "noSplit" && isMine ? "owner" : "asking",
    },
    t,
  );
  const range = job.quotedPriceCents === null ? priceText(null, job.jobType) : null;
  const canChange = share && row?.state === "ready" && !share.change;
  return (
    <DrawerSection>
      <DrawerFacts
        items={[
          ...rows.map(({ key, label, value, isTotal }) => ({
            label,
            value,
            isTotal,
            ...(key === TECH_SHARE_ROW &&
              canChange && {
                end: (
                  <span ref={change}>
                    <RowButton onClick={share.onChange} aria-label={t("jobPage.changeShare")}>
                      {t("jobs.money.change")}
                    </RowButton>
                  </span>
                ),
              }),
          })),
          ...(range === null ? [] : [{ label: t("jobs.share.priceRange"), value: range }]),
          ...(row?.state === "error" ? [shareFact(row, null, change)] : []),
        ]}
      />
      {note ? <DrawerNote>{note}</DrawerNote> : null}
      {share?.change ? <ShareChangeCard change={share.change} /> : null}
    </DrawerSection>
  );
}

function PartsPart(props: Props) {
  const { job } = props;
  if (job.status === "done") return <DoneParts {...props} />;
  const isMine = isOwnJob(props);
  // Both come with the close: until then the tab says when.
  const [parts, photos] =
    job.status === "canceled"
      ? (["jobPage.noParts", "jobPage.noPhoto"] as const)
      : isMine
        ? (["jobPage.partsLaterOwn", "jobPage.photosLaterOwn"] as const)
        : (["jobPage.partsLater", "jobPage.photosLater"] as const);
  return (
    <>
      <Later title={t("jobPage.parts")} note={t(parts)} />
      <Later title={t("jobPage.photos")} note={t(photos)} />
    </>
  );
}

const Later = ({ title, note }: { title: string; note: string }) => (
  <DrawerSection title={title}>
    <DrawerNote>{note}</DrawerNote>
  </DrawerSection>
);

/** What the parts cost is with the split, for who may see it. */
function DoneParts({ job, closePhoto, correction }: Props) {
  const card = closePhoto?.card;
  const money =
    correction.shown && correction.preview.state === "ready" ? correction.preview : null;
  const cents = money?.preview.partsCents ?? null;
  return (
    <>
      {job.notPaid ? <Later title={t("jobPage.parts")} note={t("jobPage.partsNotPaid")} /> : null}
      {cents === 0 ? <Later title={t("jobPage.parts")} note={t("jobPage.noParts")} /> : null}
      {cents ? (
        <DrawerSection>
          <DrawerFacts items={[{ label: t("jobPage.parts"), value: dayMoneyText(cents) }]} />
        </DrawerSection>
      ) : null}
      <ClosePhotoCard closePhoto={closePhoto} />
      {!card || card.kind === "none" ? (
        <Later title={t("jobPage.photos")} note={t("jobPage.noPhoto")} />
      ) : null}
    </>
  );
}

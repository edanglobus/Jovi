// The owner's open job in the new look (B902, design/v4/servlex-look 6-jobs): Job, Money, Parts and photos, and History.
// ../screens/OwnerJobScreen reads the job and says what can't show; the two looks stand side by side until B920.
import type { BusinessActions, JobDetail, JobPercentPreview } from "@jovi/shared";
import { callUrl } from "@jovi/shared";
import { Button, FactRows, GroupCard, HistoryLine } from "@jovi/ui";
import { type Href, useRouter } from "expo-router";
import { type ComponentProps, type ReactElement, useState } from "react";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { EstimateCard } from "../../estimates";
import { InvoiceCard } from "../../invoices";
import {
  historyEvents,
  type JobAction,
  JobFrame,
  type JobTab,
  useContactTiles,
} from "../../job-page";
import { callTechLabel } from "../../job-words";
import { changeTechRoute } from "../../who-takes-it";
import { moneyTab, SHARE, subtitleOf } from "../job-tabs";
import type { OwnStep } from "../own-work";
import {
  canCancelJob,
  closeJobButton,
  editJobButton,
  type JobHolder,
  ownerJobView,
} from "../owner-job";
import { JobTabContent } from "./JobTabContent";
import { LateCard } from "./LateCard";
import { WhoTakes } from "./WhoTakes";

type Props = {
  job: JobDetail;
  share: JobPercentPreview;
  holder: JobHolder;
  timeZone: string;
  onShare: () => void;
  onCancel: () => void;
  onNoteRemoved: () => void;
  /** Their own job: its next step. Null: a tech does it, or nobody yet. */
  own: OwnStep | null;
  /** The Tech share sheet, while it is open. */
  sheet: ReactElement | null;
};

export function OpenJobTabs({ job: read, share, holder, timeZone, sheet, own, ...on }: Props) {
  const job = own ? { ...read, status: own.status } : read;
  const router = useRouter();
  const [tab, setTab] = useState<JobTab>("job");
  const signedIn = useSignedIn();
  const businesses = signedIn?.businesses ?? {};
  const me = signedIn?.userId ?? null;
  const ctx = { timeZone, now: new Date() };
  const view = ownerJobView(job, share.followPercent, ctx, holder);
  const { phone, address } = job.customer ?? {};
  const contact = useContactTiles({ phone, address });
  const edit = editJobButton(job, businesses);
  const close = closeJobButton(job, businesses);
  const techPhone = job.techId === me ? null : (job.techPhone ?? null);
  const callTech = techPhone ? () => contact.open(callUrl(techPhone)) : null;

  return (
    <JobFrame
      more={moreOf(job, businesses, own, { onChange: router.push, onCancel: on.onCancel })}
      parent={{ label: t("tabs.jobs"), href: "/jobs" }}
      title={view.title}
      subtitle={subtitleOf(job, ctx)}
      edit={edit && { label: edit.label, onPress: () => router.push(edit.route) }}
      tiles={[
        ...contact.tiles,
        { label: t("jobPage.photos"), icon: "camera", onPress: () => setTab("parts") },
      ]}
      hasLinkFailed={contact.hasFailed}
      tabs={{ open: tab, onOpen: setTab }}
      footer={
        own
          ? own.footer
          : footerOf({
              close: close?.isMain ? () => router.push(close.route) : null,
              callTech,
              callLabel: callTechLabel(job),
            })
      }
    >
      {own?.notice}
      {tab === "job" ? (
        <LateCard job={job} ctx={ctx} businesses={businesses} onOpen={contact.open} />
      ) : null}
      <WhoTakes
        job={job}
        givenBack={view.givenBack}
        businesses={businesses}
        isShown={tab === "job"}
      />
      <Content
        {...on}
        job={job}
        share={share}
        holder={holder}
        view={view}
        ctx={ctx}
        me={me}
        businesses={businesses}
        closeEarly={earlyClose(close, own)}
        own={own}
        callTech={close?.isMain ? callTech : null}
        tab={tab}
      />
      {sheet}
    </JobFrame>
  );
}

/** Pressed once in a while (B1028). What waits on the phone goes first. */
function moreOf(
  job: JobDetail,
  businesses: BusinessActions,
  own: OwnStep | null,
  on: { onChange: (route: Href) => void; onCancel: () => void },
): JobAction[] {
  if (own?.isWaiting) return [];
  const change = changeTechRoute(job, job.businessId, businesses);
  return [
    ...(change ? [{ label: t("whoTakesIt.changeTech"), onPress: () => on.onChange(change) }] : []),
    ...(canCancelJob(job, businesses)
      ? [{ label: t("board.actions.cancel"), isRed: true, onPress: on.onCancel }]
      : []),
  ];
}

/** Before the tech is there the close waits at the end of the tab. */
const earlyClose = (close: ReturnType<typeof closeJobButton>, own: OwnStep | null) =>
  close && !close.isMain && !own?.isWaiting ? close : null;

type ContentProps = Omit<ComponentProps<typeof JobTabContent>, "onNoteRemoved"> &
  Omit<Props, "timeZone" | "sheet" | "onCancel"> & { tab: JobTab };

function Content({ tab, share, holder, onShare, ...of }: ContentProps) {
  const { job, me, ctx } = of;
  switch (tab) {
    case "job":
      return <JobTabContent {...of} />;
    case "money":
      return <MoneyContent job={job} share={share} holder={holder} onShare={onShare} />;
    case "parts":
      return <PartsContent isMine={job.techId !== null && job.techId === me} />;
    case "history":
      return <HistoryLine events={historyEvents(job.timeline, job.techName, ctx)} />;
  }
}

/** One button: the close once the tech is there, before that the person who can say when. */
function footerOf({
  close,
  callTech,
  callLabel,
}: {
  close: (() => void) | null;
  callTech: (() => void) | null;
  callLabel: string;
}): ReactElement | undefined {
  if (close) return <Button onPress={close}>{t("techJob.closeJob")}</Button>;
  if (!callTech) return undefined;
  return (
    <Button icon="phone" onPress={callTech}>
      {callLabel}
    </Button>
  );
}

function MoneyContent({
  job,
  share,
  holder,
  onShare,
}: Pick<Props, "job" | "share" | "holder" | "onShare">) {
  const { rows, note } = moneyTab(job, share, holder);
  return (
    <>
      <FactRows
        rows={rows.map((row) =>
          row.key === SHARE
            ? {
                ...row,
                action: {
                  label: t("whoTakesIt.change"),
                  spoken: t("jobPage.changeShare"),
                  onPress: onShare,
                },
              }
            : row,
        )}
      />
      {note ? <GroupCard note={note} /> : null}
      <EstimateCard businessId={job.businessId} jobId={job.id} status={job.status} />
      <InvoiceCard businessId={job.businessId} job={job} />
    </>
  );
}

/** Both come with the close: until then the tabs say when. */
function PartsContent({ isMine }: { isMine: boolean }) {
  return (
    <>
      <GroupCard
        title={t("jobPage.parts")}
        note={t(isMine ? "jobPage.partsLaterOwn" : "jobPage.partsLater")}
      />
      <GroupCard
        title={t("jobPage.photos")}
        note={t(isMine ? "jobPage.photosLaterOwn" : "jobPage.photosLater")}
      />
    </>
  );
}

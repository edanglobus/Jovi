// The first tab of the owner's open job (B902): who can take it or how far it is, then what, when, who, how much and
// where, what to know before going in, and at the end what is pressed once in a while.
import { type BusinessActions, type JobDetail, waitsForTech } from "@jovi/shared";
import {
  Button,
  type FactRow,
  FactRows,
  GroupCard,
  InfoRow,
  ListRow,
  StepLine,
  TextLink,
} from "@jovi/ui";
import { type Href, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { t } from "../../../i18n";
import { DoNowDialog, type NowJob, nowJob } from "../../do-now";
import { jobLine, stepTimes, useContactFacts } from "../../job-page";
import { NextTimeCard } from "../../next-time-note";
import { changeTechRoute, WhoCanTake } from "../../who-takes-it";
import { callTechLabel, jobFacts } from "../job-tabs";
import { canCancelJob, editJobButton, type OwnerJobContext, type OwnerJobView } from "../owner-job";

type Props = {
  job: JobDetail;
  view: OwnerJobView;
  ctx: OwnerJobContext;
  me: string | null;
  businesses: BusinessActions;
  /** Close job before the tech is there: the next step is usually the tech's, so it waits at the end. */
  closeEarly: { label: string; route: Href } | null;
  /** Once Close job is the main button. */
  callTech: (() => void) | null;
  onCancel: () => void;
  onNoteRemoved: () => void;
};

export function JobTabContent(props: Props) {
  const { job, view, ctx, businesses, onNoteRemoved } = props;
  const line = jobLine(job.status, stepTimes(job.timeline), ctx);
  return (
    <>
      {view.givenBack ? (
        <GroupCard>
          <InfoRow icon="undo" label={view.givenBack.title} value={view.givenBack.line} />
        </GroupCard>
      ) : null}
      {waitsForTech(job.status) ? <WhoCanTake businessId={job.businessId} jobId={job.id} /> : null}
      {line ? <StepLine {...line} /> : null}
      <Facts {...props} />
      <BeforeYouGoIn know={view.know} edit={editJobButton(job, businesses)} job={job} />
      <NextTimeCard
        businessId={job.businessId}
        note={job.nextTimeNote}
        timeZone={ctx.timeZone}
        onRemoved={onNoteRemoved}
      />
      <LastButtons {...props} />
    </>
  );
}

function Facts({ job, view, ctx, me, businesses }: Props) {
  const router = useRouter();
  const [doingNow, setDoingNow] = useState<NowJob | null>(null);
  const { phone, address } = job.customer ?? {};
  const contact = useContactFacts({ phone, address, all: view.contact?.all ?? null });
  const facts = jobFacts(job, ctx, me);
  const change = changeTechRoute(job, job.businessId, businesses);
  const now = nowOf(job, view.title, ctx, { me, businesses });
  const rows: FactRow[] = [
    facts.job,
    {
      ...facts.time,
      ...(now && {
        action: {
          label: t("doNow.button"),
          spoken: t("today.buttonFor", { button: t("doNow.button"), title: view.title }),
          onPress: () => setDoingNow(now),
        },
      }),
    },
    ...(facts.tech
      ? [
          {
            ...facts.tech,
            ...(change && {
              action: {
                label: t("whoTakesIt.change"),
                spoken: t("whoTakesIt.changeTitle"),
                onPress: () => router.push(change),
              },
            }),
          },
        ]
      : []),
    facts.price,
    ...(facts.tax ? [facts.tax] : []),
    ...contact.rows,
  ];
  return (
    <>
      <FactRows rows={rows} />
      {contact.copyAll ? (
        <Button
          variant="tertiary"
          size="sm"
          icon={contact.copyAll.isDone ? "check" : "copy"}
          aria-label={t("copy.allSpoken")}
          onPress={contact.copyAll.onPress}
        >
          {contact.copyAll.label}
        </Button>
      ) : null}
      {doingNow ? <DoNowDialog job={doingNow} onClose={() => setDoingNow(null)} /> : null}
    </>
  );
}

/** Only a job that is planned for later can be done now instead. */
function nowOf(
  job: JobDetail,
  title: string,
  ctx: OwnerJobContext,
  { me, businesses }: Pick<Props, "me" | "businesses">,
): NowJob | null {
  if (me === null || job.scheduledAt === null || new Date(job.scheduledAt) <= ctx.now) return null;
  return nowJob(
    { ...job, title, start: job.scheduledAt },
    { userId: me, actions: businesses[job.businessId] ?? [], timeZone: ctx.timeZone },
  );
}

function BeforeYouGoIn({
  know,
  edit,
  job,
}: {
  know: OwnerJobView["know"];
  edit: ReturnType<typeof editJobButton>;
  job: JobDetail;
}) {
  const router = useRouter();
  const hasNote = Boolean(job.customer?.notes);
  // Without the customer the note is not theirs to see, so there is none to add either.
  const link =
    edit && job.customer ? (
      <TextLink
        aria-label={t(hasNote ? "jobPage.editNote" : "jobPage.addNote")}
        onPress={() => router.push(edit.route)}
      >
        {t(hasNote ? "jobPage.edit" : "jobPage.add")}
      </TextLink>
    ) : undefined;
  if (know.length === 0) {
    return link ? (
      <GroupCard>
        <ListRow title={t("jobPage.before")} line={t("jobPage.noNote")} end={link} />
      </GroupCard>
    ) : null;
  }
  return (
    <GroupCard title={t("jobPage.before")} action={link}>
      {know.map(({ key, label, value }) => (
        <InfoRow key={key} label={label} value={value} />
      ))}
    </GroupCard>
  );
}

function LastButtons({ job, businesses, closeEarly, callTech, onCancel }: Props) {
  const router = useRouter();
  return (
    <View>
      {callTech ? (
        <Button variant="tertiary" onPress={callTech}>
          {callTechLabel(job)}
        </Button>
      ) : null}
      {closeEarly ? (
        <Button variant="tertiary" onPress={() => router.push(closeEarly.route)}>
          {closeEarly.label}
        </Button>
      ) : null}
      {canCancelJob(job, businesses) ? (
        <Button variant="quietDestructive" onPress={onCancel}>
          {t("board.actions.cancel")}
        </Button>
      ) : null}
    </View>
  );
}

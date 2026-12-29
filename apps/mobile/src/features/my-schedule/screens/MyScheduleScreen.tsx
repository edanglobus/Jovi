// My schedule (B138): the tech's own taken jobs for the week across their businesses, by day, with
// business chips when there are two or more. Still-open jobs from before today show above today (B88);
// a row opens the job.
import { type ScheduleJob, tokens } from "@jovi/shared";
import { Badge, ChoiceChips, EmptyRow, FormNote, GroupCard, ListRow } from "@jovi/ui";
import { useState } from "react";
import { ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { BackPage, ReadNote } from "../../shell";
import { useMySchedule, useReminderSettings } from "../hooks/use-my-schedule";
import {
  agendaGroups,
  businessChips,
  reminderNote,
  rowOpen,
  scheduleRow,
  scheduleView,
  statusPill,
  todayLine,
} from "../schedule";

// ChoiceChips takes strings; this stands for "All businesses".
const ALL = "all";

export function MyScheduleScreen({
  onOpenJob,
}: {
  onOpenJob: (businessId: string, jobId: string) => void;
}) {
  const { bottom } = useSafeAreaInsets();
  const { schedule, earlier, state } = useMySchedule();
  const [businessId, setBusinessId] = useState<string | null>(null);
  const data = schedule.data;
  const settings = useReminderSettings(data?.businesses.map((business) => business.id) ?? []);
  const groups = data ? agendaGroups(data, businessId, earlier) : [];
  const chips = data
    ? businessChips(data).map((chip) => ({ value: chip.id ?? ALL, label: chip.label }))
    : [];
  const view = scheduleView({
    state,
    hasData: data !== undefined,
    groups: groups.length,
    chips: chips.length,
  });
  const reminder = data
    ? reminderNote(
        data,
        groups.flatMap(({ jobs }) => jobs),
        settings,
      )
    : null;
  const note = view.offlineNote ? "offline" : view.card;

  const row = (job: ScheduleJob) => {
    if (!data) return null;
    const pill = statusPill(job.status);
    const open = rowOpen(job);
    return (
      <ListRow
        key={job.id}
        {...scheduleRow(data, job, view.chips && businessId === null)}
        {...(pill && {
          end: (
            <Badge tone={pill.tone} hollow={pill.hollow}>
              {pill.label}
            </Badge>
          ),
        })}
        onPress={() => onOpenJob(open.businessId, open.jobId)}
      />
    );
  };

  return (
    <BackPage
      title={t("mySchedule.title")}
      {...(data && { subtitle: todayLine(data, new Date(), businessId) })}
      parent={{ label: t("tabs.today"), href: "/today" }}
    >
      <ScrollView
        contentContainerStyle={{ gap: tokens.space[4], paddingBottom: bottom + tokens.space[6] }}
      >
        {note && note !== "empty" ? (
          <ScheduleNote state={note} onRetry={() => void schedule.refetch()} />
        ) : null}
        {view.chips ? (
          <ChoiceChips
            label={t("mySchedule.pickBusiness")}
            choices={chips}
            picked={businessId ?? ALL}
            onPick={(value) => setBusinessId(value === ALL ? null : value)}
          />
        ) : null}
        {view.card === "empty" ? (
          <GroupCard>
            <EmptyRow
              icon="calendar"
              title={t("mySchedule.empty")}
              body={t("mySchedule.emptyBody")}
            />
          </GroupCard>
        ) : null}
        {groups.map(({ title, jobs }) => (
          <GroupCard key={title} title={title} count={t("mySchedule.jobs", { count: jobs.length })}>
            {jobs.map(row)}
          </GroupCard>
        ))}
        {reminder ? <FormNote>{reminder}</FormNote> : null}
      </ScrollView>
    </BackPage>
  );
}

function ScheduleNote({
  state,
  onRetry,
}: {
  state: "loading" | "failed" | "offline";
  onRetry: () => void;
}) {
  if (state === "loading") return <ReadNote text={t("mySchedule.loading")} />;
  const isError = state === "failed";
  return (
    <ReadNote
      isPage
      isError={isError}
      text={t(`mySchedule.${state}`)}
      line={t(`mySchedule.${state}Body`)}
      retry={{
        label: t(isError ? "mySchedule.retry" : "mySchedule.checkConnection"),
        onPress: onRetry,
      }}
    />
  );
}

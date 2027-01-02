// My schedule (B138): the tech's own taken jobs for the week across their businesses, by day, with
// business chips when there are two or more. Still-open jobs from before today show above today (B88);
// a row opens the job.
import { type ScheduleJob, tokens } from "@jovi/shared";
import { Badge, ChoiceChips, EmptyRow, FormNote, GroupCard, ListRow } from "@jovi/ui";
import { useState } from "react";
import { ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { ThingCard } from "../../brand";
import { BackPage, OfflineBar, ReadNote } from "../../shell";
import { ScheduleDays, ScheduleLoading } from "../components/ScheduleDays";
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
import { weekLine } from "../schedule-look";

// ChoiceChips takes strings; this stands for "All businesses".
const ALL = "all";

type OnOpenJob = (businessId: string, jobId: string) => void;

export function MyScheduleScreen({ onOpenJob }: { onOpenJob: OnOpenJob }) {
  const isNewLook = useIsNewLook();
  const page = useSchedulePage();
  return isNewLook ? (
    <WeekPage page={page} onOpenJob={onOpenJob} />
  ) : (
    <AgendaPage page={page} onOpenJob={onOpenJob} />
  );
}

/** What both looks show: the read, the picked business and the line on reminders. */
function useSchedulePage() {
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
  return { schedule, data, earlier, businessId, setBusinessId, groups, chips, view, reminder };
}

type PageProps = { page: ReturnType<typeof useSchedulePage>; onOpenJob: OnOpenJob };

/** The new look (B949). */
function WeekPage({ page, onOpenJob }: PageProps) {
  const { schedule, data, earlier, businessId, setBusinessId, view, reminder } = page;
  const hasDays = data !== undefined && (view.chips || view.card !== "empty");
  return (
    <BackPage
      isTab
      title={t("mySchedule.title")}
      {...(hasDays && { subtitle: weekLine(data, businessId) })}
      parent={{ label: t("tabs.today"), href: "/today" }}
    >
      {hasDays ? (
        <ScheduleDays
          schedule={data}
          earlier={earlier}
          businessId={businessId}
          onBusiness={setBusinessId}
          note={view.offlineNote ? <OfflineBar /> : null}
          reminder={reminder}
          onOpen={(job) => onOpenJob(job.businessId, job.id)}
        />
      ) : (
        <NoDays card={view.card} onRetry={() => void schedule.refetch()} />
      )}
    </BackPage>
  );
}

function AgendaPage({ page, onOpenJob }: PageProps) {
  const { schedule, data, businessId, setBusinessId, groups, chips, view, reminder } = page;
  const { bottom } = useSafeAreaInsets();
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

/** The new look with no days to show: loading, nothing booked, or it didn't load. */
function NoDays({
  card,
  onRetry,
}: {
  card: ReturnType<typeof scheduleView>["card"];
  onRetry: () => void;
}) {
  if (card === "loading") return <ScheduleLoading />;
  if (card === "empty")
    return (
      <ThingCard thing="done" title={t("mySchedule.empty")} body={t("mySchedule.emptyBody")} />
    );
  return card ? <ScheduleNote state={card} onRetry={onRetry} /> : null;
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

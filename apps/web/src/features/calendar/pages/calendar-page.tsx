import type { Calendar, CalendarJob } from "@jovi/shared";
import { DRAWER_ROOM, EmptyNote } from "@jovi/ui/web";
import { useState } from "react";
import { t } from "../../../i18n";
import { LateAssigns, lateOnce } from "../../jobs";
import { usePhoneWindow } from "../../shell";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  useNow,
  useSentMessage,
  useTimeOff,
} from "../../ui";
import { countLine } from "../blocks";
import {
  askedDay,
  browserDay,
  businessToday,
  type CalendarView,
  shiftDay,
  shownDay,
  toolbarTitle,
} from "../calendar";
import { AssignDrawer } from "../components/AssignDrawer";
import { CalendarGrid } from "../components/CalendarGrid";
import { JobSide } from "../components/JobSide";
import { StateBanner } from "../components/StateBanner";
import { TechBusyDialog } from "../components/TechBusyDialog";
import { Toolbar } from "../components/Toolbar";
import { type OnSent, useAssign } from "../hooks/use-assign";
import { useCalendar } from "../hooks/use-calendar";
import { useCalendarJob } from "../hooks/use-calendar-job";
import { useListPicks } from "../hooks/use-list-picks";
import { useSlots } from "../hooks/use-slots";
import { useTechsNow } from "../hooks/use-techs-now";
import { hasTimeAhead } from "../slot";

/** Keeps the line's height while there is nothing to count, so the page does not jump. */
const NO_LINE = "\u00a0";

/** Assign holds the job it was opened on, so a refused calendar closes it. */
function useAssignOnPage(
  calendar: Calendar | undefined,
  now: Date,
  wasRefused: boolean,
  onSent: OnSent,
) {
  const assign = useAssign(calendar, now, onSent);
  if (wasRefused && assign.drawer) assign.onReplace();
  return assign;
}

/** Null: today, by the browser's date until the first read says where the business is. */
function useAskedDay(now: Date) {
  const [picked, setDay] = useState<string | null>(null);
  const [zone, setHeld] = useState<string | null>(null);
  const setZone = (read: string | undefined) => {
    if (read && read !== zone) setHeld(read);
  };
  return { day: askedDay(picked, zone, now), setDay, setZone };
}

/** How to add a job on a day with none: a phone's window has a list with a button, not hours to press. */
const FREE_WORDS = {
  grid: { day: "calendar.freeDay", week: "calendar.freeWeek" },
  list: { day: "calendar.freeDayList", week: "calendar.freeWeekList" },
} as const;

/** `/calendar`: one business day by tech, or its week (F11). View and day are page state. */
export function CalendarPage() {
  const [view, setView] = useState<CalendarView>("day");
  const now = useNow();
  const isPhone = usePhoneWindow();
  const picks = useListPicks();
  const { day, setDay, setZone } = useAskedDay(now);
  const { businessId, calendar: read, state, wasRefused, retry } = useCalendar(view, day);
  const slots = useSlots(businessId);
  // After a 403 or 404 nothing held may show, the open job's panel either.
  const calendar: Calendar | undefined = state === "error" ? undefined : read;
  setZone(calendar?.timeZone);
  const shown = shownDay(calendar, day);
  const today = calendar ? businessToday(now, calendar.timeZone) : browserDay(now);
  const isNow = shown === today;
  const techsNow = useTechsNow(businessId, calendar !== undefined && view === "day" && isNow);
  const { timeOff } = useTimeOff({ businessId, from: calendar?.from ?? null });
  // What names a job may not show then: it waits for a good read.
  const isHidden = wasRefused || state === "error";
  const { say } = useSentMessage(isHidden ? null : businessId);
  const assign = useAssignOnPage(calendar, now, wasRefused, ({ businessId: of, job, tech }) =>
    say({
      businessId: of,
      what: job.customerName ?? job.jobType.name,
      tech,
      onChange: opener(job) ?? undefined,
    }),
  );
  const side = useCalendarJob(businessId, calendar, state === "error");

  const allLate = lateOnce(assign.late, side.panel.late);
  const late = isHidden ? allLate.filter((one) => one.isDone) : allLate;

  // One panel at a time: a job's, or Assign and Move.
  function opener(job: CalendarJob) {
    const start = assign.opener(job);
    return (
      start &&
      (() => {
        side.onReplace();
        start();
      })
    );
  }

  if (state === "no_access") {
    return (
      <>
        <PageHeader title={t("calendar.title")} />
        <EmptyState icon="user" title={t("calendar.noAccess")} body={t("calendar.noAccessBody")} />
      </>
    );
  }

  const onOpen = (job: CalendarJob) => {
    assign.onReplace();
    side.onOpen(job);
  };

  const body = () => {
    if (state === "loading") return <LoadingState />;
    if (state === "error") {
      return (
        <ErrorState
          title={t("calendar.error")}
          body={t("calendar.errorBody")}
          onRetry={retry}
          retryVariant="secondary"
        />
      );
    }
    if (!calendar) return null;
    const canAdd = slots !== null && calendar.jobs.length === 0 && hasTimeAhead(calendar, now);
    const grid = (
      <CalendarGrid
        {...{ view, calendar, now, today, techsNow, timeOff, slots, picks }}
        preview={assign.preview}
        actions={{ onOpen, opener }}
        onOpenDay={(open) => {
          setDay(open);
          setView("day");
        }}
      />
    );
    if (!canAdd) return grid;
    return (
      <div style={{ display: "grid", gap: "var(--space-lg)" }}>
        <EmptyNote
          icon="calendar"
          title={t("calendar.free")}
          body={t(FREE_WORDS[isPhone ? "list" : "grid"][view])}
        />
        {grid}
      </div>
    );
  };

  return (
    <>
      {/* Its own layer, so the banners stay under an open panel, which keeps its room free. */}
      <div
        className={side.job || assign.drawer ? DRAWER_ROOM : undefined}
        style={{ isolation: "isolate" }}
      >
        <LateAssigns late={late} />
        <PageHeader
          title={t("calendar.title")}
          subtitle={calendar ? countLine(view, { calendar, now }) : NO_LINE}
        />
        <Toolbar
          view={view}
          title={toolbarTitle(view, shown, isPhone)}
          onBack={() => setDay(shiftDay(shown, view, -1))}
          onAhead={() => setDay(shiftDay(shown, view, 1))}
          onToday={isNow ? null : () => setDay(null)}
          onView={setView}
        />
        <StateBanner state={state} onRetry={retry} />
        {body()}
      </div>
      <JobSide view={side} />
      {assign.drawer ? <AssignDrawer {...assign.drawer} /> : null}
      {assign.busy ? <TechBusyDialog {...assign.busy} /> : null}
    </>
  );
}

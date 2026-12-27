import type { Calendar, CalendarJob } from "@jovi/shared";
import { DRAWER_ROOM, EmptyNote } from "@jovi/ui/web";
import { useState } from "react";
import { t } from "../../../i18n";
import { LateAssigns, lateOnce } from "../../jobs";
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
  browserDay,
  businessToday,
  type CalendarView,
  shiftDay,
  shownDay,
  toolbarTitle,
  weekStart,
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

/** `/calendar`: one business day by tech, or its week (F11). View and day are page state. */
export function CalendarPage() {
  // The browser's date first: the business time zone is known only after the first read.
  const [day, setDay] = useState(() => browserDay(new Date()));
  const [view, setView] = useState<CalendarView>("day");
  const now = useNow();
  const { businessId, calendar: read, state, wasRefused, retry } = useCalendar(view, day);
  const slots = useSlots(businessId);
  // After a 403 or 404 nothing held may show, the open job's panel either.
  const calendar: Calendar | undefined = state === "error" ? undefined : read;
  const shown = shownDay(view, calendar, day);
  const today = calendar ? businessToday(now, calendar.timeZone) : browserDay(now);
  const isNow = shown === (view === "week" ? weekStart(today) : today);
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
        {...{ view, calendar, now, today, techsNow, timeOff, slots }}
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
          body={t(view === "week" ? "calendar.freeWeek" : "calendar.freeDay")}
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
          title={toolbarTitle(view, shown)}
          onBack={() => setDay(shiftDay(shown, view, -1))}
          onAhead={() => setDay(shiftDay(shown, view, 1))}
          onToday={isNow ? null : () => setDay(today)}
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

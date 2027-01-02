import type { Calendar, CalendarJob } from "@jovi/shared";
import { DRAWER_ROOM, EmptyNote } from "@jovi/ui/web";
import { useState } from "react";
import { t } from "../../../i18n";
import { useUserId } from "../../auth";
import { LateAssigns, lateOnce, TechBusyDialog } from "../../jobs";
import { useIsNewLook } from "../../new-look";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  useNow,
  usePhoneWindow,
  useSentMessage,
  useTimeOff,
} from "../../ui";
import { countLine } from "../blocks";
import type { CalendarView } from "../calendar";
import { AssignDrawer } from "../components/AssignDrawer";
import { CalendarGrid } from "../components/CalendarGrid";
import { DayStrip } from "../components/DayStrip";
import { JobSide } from "../components/JobSide";
import { StateBanner } from "../components/StateBanner";
import { Toolbar } from "../components/Toolbar";
import { type OnSent, useAssign } from "../hooks/use-assign";
import { useCalendarJob } from "../hooks/use-calendar-job";
import { useListPicks } from "../hooks/use-list-picks";
import { useShownDays } from "../hooks/use-shown-days";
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
  const isNewLook = useIsNewLook();
  const me = useUserId();
  const look = isNewLook ? { me } : undefined;
  const days = useShownDays({ view, now, isNewLook, isPhone });
  const { businessId, calendar, state, wasRefused, retry, today, isNow } = days;
  const slots = useSlots(businessId);
  const techsNow = useTechsNow(businessId, calendar !== undefined && view === "day" && isNow);
  const { timeOff } = useTimeOff({ businessId, from: days.readFrom });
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
    // The new look gives a job in its panel, where who can take it comes first (B957).
    if (start && isNewLook) return () => onOpen(job);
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
          isPage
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
        look={look}
        preview={assign.preview}
        actions={{ onOpen, opener }}
        onOpenDay={(open) => {
          days.onDay(open);
          setView("day");
        }}
      />
    );
    if (!canAdd) return grid;
    return (
      <div className="calendar-free">
        <EmptyNote
          icon="calendar"
          title={t("calendar.free")}
          body={t(FREE_WORDS[isPhone ? "list" : "grid"][view])}
        />
        {grid}
      </div>
    );
  };

  const toolbar = (
    <Toolbar
      {...days.toolbar}
      view={view}
      isInHeader={isNewLook}
      onToday={days.onToday}
      onView={setView}
    />
  );
  return (
    <>
      {/* Its own layer, so the banners stay under an open panel, which keeps its room free. */}
      <div
        className={[
          isNewLook && !isPhone && "calendar-full",
          (side.job || assign.drawer) && DRAWER_ROOM,
        ]
          .filter(Boolean)
          .join(" ")}
        style={{ isolation: "isolate" }}
      >
        <LateAssigns late={late} />
        <PageHeader
          title={t("calendar.title")}
          subtitle={calendar ? countLine(view, { calendar, now, look }) : NO_LINE}
          {...(isNewLook && { tools: toolbar })}
        />
        {isNewLook ? null : toolbar}
        <DayStrip strip={days.strip} look={look} onDay={days.onDay} />
        <StateBanner state={state} onRetry={retry} />
        <div className="calendar-body">{body()}</div>
      </div>
      <JobSide view={side} />
      {assign.drawer ? <AssignDrawer {...assign.drawer} /> : null}
      {assign.busy ? <TechBusyDialog {...assign.busy} /> : null}
    </>
  );
}

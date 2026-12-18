import type { Calendar } from "@jovi/shared";
import { useState } from "react";
import { t } from "../../../i18n";
import { EmptyState, ErrorState, LoadingState, PageHeader, useNow } from "../../ui";
import {
  browserDay,
  businessToday,
  byTech,
  type CalendarPageState,
  type CalendarView,
  keptTech,
  nowLine,
  shiftDay,
  shownDay,
  toolbarTitle,
  weekdayName,
  weekStart,
  weekTitle,
} from "../calendar";
import { AssignDrawer } from "../components/AssignDrawer";
import { DayGrid } from "../components/DayGrid";
import { ERROR_MIN_HEIGHT } from "../components/looks";
import { StateBanner } from "../components/StateBanner";
import { TechBusyDialog } from "../components/TechBusyDialog";
import { TechFilter } from "../components/TechFilter";
import { Toolbar } from "../components/Toolbar";
import { WeekEmpty } from "../components/WeekEmpty";
import { WeekGrid } from "../components/WeekGrid";
import { type AssignView, useAssign } from "../hooks/use-assign";
import { useCalendar } from "../hooks/use-calendar";

type PanelProps = {
  calendar: Calendar | undefined;
  state: CalendarPageState;
  now: Date;
  view: CalendarView;
  /** The asked day (`yyyy-mm-dd`); the Week shows the week that holds it. */
  day: string;
  /** The Week's tech filter; null = All techs. */
  techId: string | null;
  /** Asks the calendar of another business day (`yyyy-mm-dd`). */
  onDay: (day: string) => void;
  onView: (view: CalendarView) => void;
  onTech: (techId: string | null) => void;
  onRetry: () => void;
  /** Assign or move from a block (B147); left out, blocks open nothing. */
  assign?: AssignView;
};

/** The held day or week under the toolbar. */
function Grid({
  calendar,
  now,
  view,
  techId,
  onDay,
  onView,
  today,
  assign,
}: PanelProps & {
  calendar: Calendar;
  today: string;
}) {
  if (view === "day") {
    return (
      <DayGrid
        calendar={calendar}
        nowMinute={nowLine(now, calendar.from, calendar.timeZone)}
        preview={assign?.preview}
        opener={assign?.opener}
      />
    );
  }
  const shown = byTech(calendar, techId);
  const thisWeek = weekStart(today) === calendar.from;
  return (
    <WeekGrid
      calendar={shown}
      today={today}
      nowMinute={thisWeek ? nowLine(now, today, calendar.timeZone) : null}
      onOpenDay={(open) => {
        onDay(open);
        onView("day");
      }}
      opener={assign?.opener}
    >
      {shown.jobs.length === 0 ? (
        <WeekEmpty range={weekTitle(calendar.from)} onThisWeek={() => onDay(today)} />
      ) : null}
    </WeekGrid>
  );
}

/** The calendar without hooks (data and state come in), so it renders in node tests. */
export function CalendarPanel(props: PanelProps) {
  const { calendar, state, now, view, day, techId, onDay, onView, onTech, onRetry } = props;
  const header = <PageHeader title={t("calendar.title")} />;
  if (state === "loading") {
    return (
      <>
        {header}
        <LoadingState />
      </>
    );
  }
  if (state === "no_access") {
    return (
      <>
        {header}
        <EmptyState icon="user" title={t("calendar.noAccess")} body={t("calendar.noAccessBody")} />
      </>
    );
  }
  const shown = shownDay(view, calendar, day);
  const today = calendar ? businessToday(now, calendar.timeZone) : browserDay(now);
  const toolbar = (
    <Toolbar
      view={view}
      title={toolbarTitle(view, shown)}
      onBack={() => onDay(shiftDay(shown, view, -1))}
      onAhead={() => onDay(shiftDay(shown, view, 1))}
      onToday={() => onDay(today)}
      onView={onView}
      filter={
        // After a 403 or 404 the held tech names must not show.
        view === "week" && calendar && state !== "error" ? (
          <TechFilter techs={calendar.techs} techId={techId} onTech={onTech} />
        ) : undefined
      }
    />
  );
  if (state === "error" || (state !== "offline" && !calendar)) {
    return (
      <>
        {header}
        {toolbar}
        <ErrorState
          title={t("calendar.error")}
          body={t("calendar.errorBody")}
          minBlockSize={ERROR_MIN_HEIGHT}
          onRetry={onRetry}
        />
      </>
    );
  }
  if (view === "day" && state === "empty" && calendar) {
    return (
      <>
        {header}
        {toolbar}
        {/* The design's Create job button waits for B101 (New job drawer). */}
        <EmptyState
          icon="calendar"
          title={t("calendar.empty", { weekday: weekdayName(calendar.from) })}
          body={t("calendar.emptyBody")}
        />
      </>
    );
  }
  return (
    <>
      {header}
      <StateBanner state={state} onRetry={onRetry} />
      {calendar ? (
        <>
          {toolbar}
          <Grid {...props} calendar={calendar} today={today} />
        </>
      ) : null}
      {props.assign?.drawer ? <AssignDrawer {...props.assign.drawer} /> : null}
      {props.assign?.busy ? <TechBusyDialog {...props.assign.busy} /> : null}
    </>
  );
}

/** `/calendar`: one business day by tech, or its week (F11). View and day are page state. */
export function CalendarPage() {
  // The browser's date first: the business time zone is known only after the first read.
  const [day, setDay] = useState(() => browserDay(new Date()));
  const [view, setView] = useState<CalendarView>("day");
  const [techId, setTechId] = useState<string | null>(null);
  const { calendar, state, retry } = useCalendar(view, day);
  const now = useNow();
  const assign = useAssign(calendar, now);
  // A picked tech the new week does not list goes back to All techs.
  const kept = view === "week" ? keptTech(calendar, techId) : techId;
  if (kept !== techId) setTechId(kept);
  return (
    <CalendarPanel
      calendar={calendar}
      state={state}
      now={now}
      view={view}
      day={day}
      techId={kept}
      onDay={setDay}
      onView={setView}
      onTech={setTechId}
      onRetry={retry}
      assign={assign}
    />
  );
}

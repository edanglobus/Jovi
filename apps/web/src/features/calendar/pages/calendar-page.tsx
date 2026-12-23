import type { Calendar, CalendarJob } from "@jovi/shared";
import { DRAWER_ROOM } from "@jovi/ui/web";
import { useState } from "react";
import { t } from "../../../i18n";
import { useBusinesses } from "../../auth";
import { LateAssigns } from "../../jobs";
import { EmptyState, ErrorState, LoadingState, PageHeader, useNow } from "../../ui";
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
import { CalendarEmpty } from "../components/CalendarEmpty";
import { CalendarGrid } from "../components/CalendarGrid";
import { JobSide } from "../components/JobSide";
import { StateBanner } from "../components/StateBanner";
import { TechBusyDialog } from "../components/TechBusyDialog";
import { Toolbar } from "../components/Toolbar";
import { useAssign } from "../hooks/use-assign";
import { useCalendar } from "../hooks/use-calendar";
import { useCalendarJob } from "../hooks/use-calendar-job";
import { useTechsNow } from "../hooks/use-techs-now";

/** Keeps the line's height while there is nothing to count, so the page does not jump. */
const NO_LINE = "\u00a0";

/** `/calendar`: one business day by tech, or its week (F11). View and day are page state. */
export function CalendarPage() {
  // The browser's date first: the business time zone is known only after the first read.
  const [day, setDay] = useState(() => browserDay(new Date()));
  const [view, setView] = useState<CalendarView>("day");
  const now = useNow();
  const businesses = useBusinesses();
  const { businessId, calendar: read, state, retry } = useCalendar(view, day);
  // After a 403 or 404 nothing held may show, the open job's panel either.
  const calendar: Calendar | undefined = state === "error" ? undefined : read;
  const shown = shownDay(view, calendar, day);
  const today = calendar ? businessToday(now, calendar.timeZone) : browserDay(now);
  const isNow = shown === (view === "week" ? weekStart(today) : today);
  const techsNow = useTechsNow(businessId, calendar !== undefined && view === "day" && isNow);
  const assign = useAssign(calendar, now);
  const side = useCalendarJob(
    state === "error" || state === "no_access" ? null : businessId,
    calendar,
  );

  // The job's panel can fail an assign late too: one line for one job.
  const said = new Set(assign.late.map((one) => `${one.jobId} ${one.title}`));
  const late = [
    ...assign.late,
    ...side.panel.late.filter((one) => !said.has(`${one.jobId} ${one.title}`)),
  ];

  if (state === "no_access") {
    return (
      <>
        <PageHeader title={t("calendar.title")} />
        <EmptyState icon="user" title={t("calendar.noAccess")} body={t("calendar.noAccessBody")} />
      </>
    );
  }

  // One panel at a time: a job's, or Assign and Move.
  const opener = (job: CalendarJob) => {
    const start = assign.opener(job);
    return (
      start &&
      (() => {
        side.onReplace();
        start();
      })
    );
  };
  const onOpen = (job: CalendarJob) => {
    assign.onReplace();
    side.onOpen(job);
  };

  const body = () => {
    if (state === "loading") return <LoadingState />;
    if (state === "error") {
      return (
        <ErrorState title={t("calendar.error")} body={t("calendar.errorBody")} onRetry={retry} />
      );
    }
    if (!calendar) return null;
    if (calendar.jobs.length === 0) {
      return (
        <CalendarEmpty
          view={view}
          isNow={isNow}
          canCreate={businessId !== null && (businesses[businessId] ?? []).includes("job.create")}
          onToday={() => setDay(today)}
        />
      );
    }
    return (
      <CalendarGrid
        {...{ view, calendar, now, today, techsNow }}
        preview={assign.preview}
        actions={{ onOpen, opener }}
        onOpenDay={(open) => {
          setDay(open);
          setView("day");
        }}
      />
    );
  };

  return (
    <>
      {/* Its own layer, so the banners stay under an open panel, which keeps its room free. */}
      <div
        className={side.job || assign.drawer ? DRAWER_ROOM : undefined}
        style={{ isolation: "isolate" }}
      >
        {state === "error" ? null : <LateAssigns late={late} />}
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

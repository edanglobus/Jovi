import type { Calendar } from "@jovi/shared";
import { useState } from "react";
import { t } from "../../../i18n";
import {
  Banner,
  EmptyState,
  ErrorState,
  LoadingState,
  OfflineBanner,
  PageHeader,
  useNow,
} from "../../ui";
import {
  browserDay,
  businessToday,
  type CalendarPageState,
  nowLine,
  shiftDay,
  weekdayName,
} from "../calendar";
import { DayGrid } from "../components/DayGrid";
import { Toolbar } from "../components/Toolbar";
import { useCalendar } from "../hooks/use-calendar";

/** The calendar without hooks (data and state come in), so it renders in node tests. */
export function CalendarPanel({
  calendar,
  state,
  now,
  onDay,
  onRetry,
}: {
  calendar: Calendar | undefined;
  state: CalendarPageState;
  now: Date;
  /** Asks the calendar of another business day (`yyyy-mm-dd`). */
  onDay: (day: string) => void;
  onRetry: () => void;
}) {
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
  if (state === "error" || (state !== "offline" && !calendar)) {
    return (
      <>
        {header}
        <ErrorState title={t("calendar.error")} onRetry={onRetry} />
      </>
    );
  }
  const toolbar = calendar ? (
    <Toolbar
      day={calendar.from}
      onBack={() => onDay(shiftDay(calendar.from, "day", -1))}
      onAhead={() => onDay(shiftDay(calendar.from, "day", 1))}
      onToday={() => onDay(businessToday(now, calendar.timeZone))}
    />
  ) : null;
  if (state === "empty" && calendar) {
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
      {state === "offline" ? <OfflineBanner onRetry={onRetry} /> : null}
      {state === "stale" ? (
        <Banner
          type="warning"
          title={t("calendar.stale")}
          body={t("calendar.staleBody")}
          action={{ label: t("ui.error.retry"), onPress: onRetry }}
        />
      ) : null}
      {calendar ? (
        <>
          {toolbar}
          <DayGrid calendar={calendar} nowMinute={nowLine(now, calendar.from, calendar.timeZone)} />
        </>
      ) : null}
    </>
  );
}

/** `/calendar`: one business day, a column per tech plus Unassigned (F11). */
export function CalendarPage() {
  // The browser's date first: the business time zone is known only after the first read.
  const [day, setDay] = useState(() => browserDay(new Date()));
  const { calendar, state, retry } = useCalendar(day);
  const now = useNow();
  return (
    <CalendarPanel calendar={calendar} state={state} now={now} onDay={setDay} onRetry={retry} />
  );
}

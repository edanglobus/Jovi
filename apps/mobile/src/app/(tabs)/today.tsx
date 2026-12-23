import { useState } from "react";
import { useSignedIn } from "../../features/auth";
import { boardBusinesses, OwnerBoards } from "../../features/board";
import { OwnerCalendars, TodaySwitch, type TodayView, todayViews } from "../../features/calendar";
import { hasScheduleRow, MyScheduleLink } from "../../features/my-schedule";
import { BusinessesLeftOutNotice, TabScreen } from "../../features/shell";
import { PendingJoin } from "../../features/team";
import { acceptsJobs, OutboxBar, TechOffers } from "../../features/tech-job";

// Someone who sees every job gets the board (B20) or the calendar (B23); a tech's offers show
// below the board, or alone.
function todayContent(boards: string[], offers: boolean, calendar: boolean) {
  if (calendar) return <OwnerCalendars businessIds={boards} />;
  if (boards.length > 0) {
    return <OwnerBoards businessIds={boards}>{offers ? <TechOffers /> : null}</OwnerBoards>;
  }
  return offers ? <TechOffers /> : null;
}

export default function TodayTab() {
  const signedIn = useSignedIn();
  const [view, setView] = useState<TodayView>("list");
  const businesses = signedIn?.businesses ?? {};
  const boards = boardBusinesses(businesses);
  // List / Calendar shows to someone who sees every job (B23); List is the board.
  const views = todayViews(Object.values(businesses).flat());
  const calendar = views.includes("calendar") && view === "calendar";
  const content = todayContent(boards, acceptsJobs(businesses), calendar);
  // Someone who works jobs gets the "My schedule" row (B138).
  const schedule = hasScheduleRow(businesses);
  const hasContent = content !== null || schedule;
  // The businesses left out notice comes first, for owners and techs (B154). Saved moves and
  // closes the API refused (B28, B94) show on top of the content. No content keeps the
  // "coming soon" state.
  return (
    <>
      <TabScreen
        tab="today"
        notice={<BusinessesLeftOutNotice />}
        // The board and the calendar, only for someone with a board, scroll by themselves.
        scroll={hasContent && boards.length === 0}
      >
        {hasContent ? (
          <>
            {views.length > 0 ? <TodaySwitch view={view} onChange={setView} /> : null}
            <OutboxBar />
            <MyScheduleLink />
            {content}
          </>
        ) : undefined}
      </TabScreen>
      <PendingJoin />
    </>
  );
}

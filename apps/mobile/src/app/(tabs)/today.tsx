import { useState } from "react";
import { useSignedIn } from "../../features/auth";
import { boardBusinesses, OwnerBoards } from "../../features/board";
import { OwnerCalendars, TodaySwitch, type TodayView, todayViews } from "../../features/calendar";
import { NewJobButton } from "../../features/new-job";
import { TabScreen } from "../../features/shell";
import { acceptsJobs, OutboxBar, TechOffers } from "../../features/tech-job";

export default function TodayTab() {
  const signedIn = useSignedIn();
  const [view, setView] = useState<TodayView>("list");
  const businesses = signedIn?.businesses ?? {};
  const boards = boardBusinesses(businesses);
  const offers = acceptsJobs(businesses);
  // List / Calendar shows to someone who sees every job (B23); List is the board.
  const views = todayViews(Object.values(businesses).flat());
  const calendar = views.includes("calendar") && view === "calendar";
  // Someone who sees every job gets the board (B20); a tech's offers show below it, or alone.
  const content = calendar ? (
    <OwnerCalendars businessIds={boards} />
  ) : boards.length > 0 ? (
    <OwnerBoards businessIds={boards}>{offers ? <TechOffers /> : null}</OwnerBoards>
  ) : offers ? (
    <TechOffers />
  ) : null;
  // Closes saved offline (B28) show on top. No content keeps the "coming soon" state.
  return (
    <TabScreen tab="today" action={<NewJobButton />}>
      {content ? (
        <>
          {views.length > 0 ? <TodaySwitch view={view} onChange={setView} /> : null}
          <OutboxBar />
          {content}
        </>
      ) : undefined}
    </TabScreen>
  );
}

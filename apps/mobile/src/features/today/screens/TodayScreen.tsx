// The Today tab (B352, design/v4/ux-review/phone-owner-today.png and phone-tech-today.png): one scroll of
// the parts the person has. Which ones, in what order, is in ../today.ts.
import { useState } from "react";
import { useTodayPicture } from "../../appearance";
import { useOffline, useSignedIn } from "../../auth";
import {
  BusinessBoard,
  boardBusinesses,
  GetStartedCard,
  useBoards,
  useMayShowGetStarted,
} from "../../board";
import { DoNowDialog, type NowJob } from "../../do-now";
import { hasScheduleRow, MyScheduleLink } from "../../my-schedule";
import { UnfinishedJobs } from "../../new-job";
import { NotificationsBell, useAskAfterJoining } from "../../notifications";
import { StartBusinessCard } from "../../set-up";
import { BusinessesLeftOutNotice, ReadNote, TabScreen, useBusinessNames } from "../../shell";
import { JoinTeamCard, PendingJoin, usePendingJoin } from "../../team";
import {
  acceptsJobs,
  jobRoute,
  LaterJobs,
  OfferCards,
  OutboxBar,
  TakingJobs,
  useTechDay,
  useTodayOffers,
} from "../../tech-job";
import { TodayNextJob } from "../components/TodayNextJob";
import { shownParts, streetJobs, type TodayPart, todayLine, todayParts } from "../today";

export function TodayScreen() {
  const signedIn = useSignedIn();
  const businesses = signedIn?.businesses ?? {};
  const boards = useBoards(boardBusinesses(businesses));
  const names = useBusinessNames(signedIn?.userId ?? "", boards.length > 1);
  const join = usePendingJoin();
  useAskAfterJoining(join.isOpen);
  const [doingNow, setDoingNow] = useState<NowJob | null>(null);
  const offers = useTodayOffers(acceptsJobs(businesses));
  const tech = useTechDay(hasScheduleRow(businesses));
  const { day, schedule, earlier, problem } = tech;
  // A schedule that can't load takes the next job's place, so nobody misses one without a word.
  const hasNextJob = Boolean(day?.next) || problem !== null;
  const parts = todayParts(businesses, { hasNextJob });
  const isInNone = Object.keys(businesses).length === 0;

  // Read at each draw, as the phone may travel; `useBoards` draws again at the front.
  const now = new Date();
  const boardsRead = boards.map(({ board }) => board);
  const shown = shownParts({ offers, tech, boards, isOffline: useOffline() });
  const backdrop = useTodayPicture({
    hour: now.getHours(),
    jobs: streetJobs({
      now,
      businesses,
      boards: boardsRead,
      schedule,
      hasProblem: shown.hasProblem,
    }),
    hasMascot: useMayShowGetStarted(boards.map(({ businessId }) => businessId)),
  });

  const partOf = (part: TodayPart) => {
    switch (part.kind) {
      case "offers":
        return <OfferCards key="offers" offers={shown.offers} />;
      case "getStarted":
        return <GetStartedCard key={`started-${part.businessId}`} businessId={part.businessId} />;
      case "nextJob":
        return shown.hasNextJobRead ? (
          <TodayNextJob key="next" tech={tech} onDoNow={setDoingNow} />
        ) : null;
      case "board": {
        const read = shown.boards.find(({ businessId }) => businessId === part.businessId);
        // Two boards need their names; one is the person's only one.
        const name =
          boards.length > 1 ? names?.find(({ id }) => id === part.businessId)?.name : undefined;
        return read ? (
          <BusinessBoard
            key={part.businessId}
            read={read}
            name={name ?? null}
            jobRoute={jobRoute}
            onDoNow={setDoingNow}
          />
        ) : null;
      }
      case "laterOwn":
        return <LaterJobs key="later" day={day} onDoNow={setDoingNow} />;
      case "waiting":
        // Not read yet counts as busy, so the row does not come and go.
        return (
          <TakingJobs key="waiting" hasOffer={offers.count !== 0} hasNextJob={hasNextJob || !day} />
        );
      case "schedule":
        return <MyScheduleLink key="schedule" earlier={earlier} />;
    }
  };

  return (
    <>
      <TabScreen
        tab="today"
        titleAction={<NotificationsBell />}
        subtitle={todayLine({
          now,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          boards: boardsRead,
          schedule,
        })}
        notice={<BusinessesLeftOutNotice />}
        scroll={parts.length > 0 || isInNone}
        backdrop={backdrop}
      >
        {parts.length > 0 ? (
          <>
            {/* Saved moves and closes the API refused (B28, B94) come before every part. */}
            <OutboxBar />
            {shown.note ? <ReadNote {...shown.note} /> : null}
            <UnfinishedJobs />
            {parts.map(partOf)}
          </>
        ) : isInNone ? (
          <>
            {join.isOpen ? null : <StartBusinessCard />}
            <JoinTeamCard />
          </>
        ) : undefined}
      </TabScreen>
      <PendingJoin {...join} />
      {doingNow ? <DoNowDialog job={doingNow} onClose={() => setDoingNow(null)} /> : null}
    </>
  );
}

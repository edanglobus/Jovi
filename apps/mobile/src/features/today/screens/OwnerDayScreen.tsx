// Today in the new look for someone who runs a business (B899, design/v4/servlex-look): the blue card, then each
// business's day. Everything it reads is what ./TodayScreen reads. ADR 0028: the two stand side by side until B920.
import { DEFAULT_LOCALE, formatLongDay } from "@jovi/shared";
import { useState } from "react";
import { t } from "../../../i18n";
import { useDayOnPage } from "../../appearance";
import type { useSignedIn } from "../../auth";
import { DayBoard, DayHead, GetStartedCard } from "../../board";
import { DoNowDialog, type NowJob } from "../../do-now";
import { MyScheduleLink } from "../../my-schedule";
import { UnfinishedJobs } from "../../new-job";
import { NotificationsBell, useAskAfterJoining } from "../../notifications";
import { BusinessesLeftOutNotice, ReadNote, TabScreen } from "../../shell";
import { PendingJoin, usePendingJoin } from "../../team";
import { OfferCards, OutboxBar, TakingJobs } from "../../tech-job";
import { MyThanks } from "../../thanks";
import { NoJobsAhead } from "../components/NoJobsAhead";
import { WorkElsewhere } from "../components/WorkElsewhere";
import { useOwnerDay } from "../hooks/use-owner-day";

export function OwnerDayScreen({
  signedIn,
}: {
  signedIn: NonNullable<ReturnType<typeof useSignedIn>>;
}) {
  const own = useOwnerDay(signedIn);
  const { days, has, isFirstDay, isQuiet, name, shown, tech, worksElsewhere } = own;
  const join = usePendingJoin();
  useAskAfterJoining(join.isOpen);
  const [doingNow, setDoingNow] = useState<NowJob | null>(null);
  // Under the day's numbers; with two businesses, over both.
  const isOneBoard = shown.boards.length === 1;
  const offerCards = has("offers") ? <OfferCards offers={shown.offers} /> : null;
  // The mascot stands in the page here, so the picture behind it never has him.
  useDayOnPage({ jobs: null, hasMascot: isQuiet || isFirstDay });

  return (
    <>
      <TabScreen
        tab="today"
        over={formatLongDay(own.today, DEFAULT_LOCALE)}
        titleAction={<NotificationsBell />}
        notice={<BusinessesLeftOutNotice />}
      >
        {/* Saved moves and closes the API refused (B28, B94) come before every part. */}
        <OutboxBar />
        {shown.note ? <ReadNote {...shown.note} /> : null}
        <DayHead days={days} name={name} />
        {isQuiet ? (
          <NoJobsAhead name={name} line={t("day.quietLine")} hasMascot={!isFirstDay} />
        ) : null}
        <UnfinishedJobs />
        {isOneBoard ? null : offerCards}
        {has("thanks") ? <MyThanks timeZone={own.timeZone} /> : null}
        {shown.boards.map((read) => (
          <DayBoard
            key={read.businessId}
            read={read}
            of={days.find(({ view }) => view.businessId === read.businessId)}
            name={own.nameOf(read.businessId)}
          >
            {isOneBoard ? offerCards : null}
            <GetStartedCard businessId={read.businessId} />
          </DayBoard>
        ))}
        {worksElsewhere ? (
          <WorkElsewhere tech={tech} isRead={shown.hasNextJobRead} onDoNow={setDoingNow} />
        ) : null}
        {has("waiting") ? (
          <TakingJobs hasOffer={own.hasOffer} hasNextJob={Boolean(tech.day?.next) || !tech.day} />
        ) : null}
        {has("schedule") ? <MyScheduleLink earlier={tech.earlier} /> : null}
      </TabScreen>
      <PendingJoin {...join} />
      {doingNow ? <DoNowDialog job={doingNow} onClose={() => setDoingNow(null)} /> : null}
    </>
  );
}

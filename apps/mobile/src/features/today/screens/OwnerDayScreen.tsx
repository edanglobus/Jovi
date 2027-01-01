// Today in the new look for someone who runs a business (B899, design/v4/servlex-look): the blue card, then each
// business's day. Everything it reads is what ./TodayScreen reads. ADR 0028: the two stand side by side until B920.
import { DEFAULT_LOCALE, formatLongDay } from "@jovi/shared";
import { DayCardShape, space } from "@jovi/ui";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useDayOnPage } from "../../appearance";
import type { useSignedIn } from "../../auth";
import { canSwipe, type DayAct, DayBoard, DayHead, GetStartedCard } from "../../board";
import { DoNowDialog, type NowJob } from "../../do-now";
import { MyScheduleRow } from "../../my-schedule";
import { UnfinishedJobs } from "../../new-job";
import { NotificationsBell, useAskAfterJoining } from "../../notifications";
import { FindButton } from "../../search";
import { BusinessesLeftOutNotice, ReadNote, TabScreen } from "../../shell";
import { PendingJoin, usePendingJoin } from "../../team";
import { OffersToTake, OfferToast, OutboxBar, TakingSwitches, useJobMoves } from "../../tech-job";
import { MyThanks } from "../../thanks";
import { QuietCard } from "../components/QuietCard";
import { WorkElsewhere } from "../components/WorkElsewhere";
import { useOwnerDay } from "../hooks/use-owner-day";
import { useSwipeHint } from "../hooks/use-swipe-hint";

export function OwnerDayScreen({
  signedIn,
}: {
  signedIn: NonNullable<ReturnType<typeof useSignedIn>>;
}) {
  const own = useOwnerDay(signedIn);
  const { days, has, isLoading, isQuiet, name, quiet, shown, tech, welcomes, worksElsewhere } = own;
  const join = usePendingJoin();
  useAskAfterJoining(join.isOpen);
  const [doingNow, setDoingNow] = useState<NowJob | null>(null);
  const { move, movingId, view: moveView } = useJobMoves();
  const onAct = (act: DayAct) => ("move" in act ? move(act.move) : setDoingNow(act.startNow));
  // The first board with a job to swipe says it, never two.
  const hinted = days.find(canSwipe)?.view.businessId;
  const hint = useSwipeHint("day.swipeHint", hinted !== undefined);
  // Under the day's numbers; with two businesses, over both.
  const isOneBoard = shown.boards.length === 1;
  const offerCards = has("offers") ? <OffersToTake offers={shown.offers} /> : null;
  const quietCard = quiet ? <QuietCard {...quiet} /> : null;
  const thanks = has("thanks") ? <MyThanks timeZone={own.timeZone} /> : null;
  // The mascot stands in the page here, so the picture behind it never has him.
  useDayOnPage({ jobs: null, hasMascot: isQuiet });

  return (
    <>
      <TabScreen
        tab="today"
        over={formatLongDay(own.today, DEFAULT_LOCALE)}
        titleAction={
          <View style={styles.actions}>
            <FindButton businesses={signedIn.businesses} />
            <NotificationsBell />
          </View>
        }
        notice={<BusinessesLeftOutNotice />}
      >
        {shown.note ? <ReadNote {...shown.note} /> : null}
        {welcomes ? (
          <GetStartedCard businessId={welcomes} welcome={{ name }} />
        ) : isLoading ? (
          <DayCardShape />
        ) : (
          <DayHead days={days} name={name} />
        )}
        {/* Under the one blue card: what waits on this phone, and what the API refused (B958). */}
        <OutboxBar works={tech.read?.works} jobs={tech.read?.schedule} />
        {moveView}
        <UnfinishedJobs />
        {isOneBoard ? null : offerCards}
        {isOneBoard ? null : quietCard}
        {isQuiet ? null : thanks}
        {shown.boards.map((read) => (
          <DayBoard
            key={read.businessId}
            read={read}
            of={days.find(({ view }) => view.businessId === read.businessId)}
            name={own.nameOf(read.businessId)}
            onAct={onAct}
            hint={read.businessId === hinted ? hint : null}
            onSwiped={hint?.onDone}
            movingId={movingId}
          >
            {isOneBoard ? offerCards : null}
            {isOneBoard ? quietCard : null}
            {welcomes ? null : <GetStartedCard businessId={read.businessId} />}
          </DayBoard>
        ))}
        {/* What is next comes before what is done. */}
        {isQuiet ? thanks : null}
        {worksElsewhere ? (
          <WorkElsewhere tech={tech} isRead={shown.hasNextJobRead} onDoNow={setDoingNow} />
        ) : null}
        {has("waiting") ? <TakingSwitches rows={own.switches} /> : null}
        {has("schedule") ? <MyScheduleRow earlier={tech.earlier} /> : null}
      </TabScreen>
      <OfferToast rail={shown.offers.rail} />
      <PendingJoin {...join} />
      {doingNow ? <DoNowDialog job={doingNow} onClose={() => setDoingNow(null)} /> : null}
    </>
  );
}

const styles = StyleSheet.create({ actions: { flexDirection: "row", gap: space.sm } });

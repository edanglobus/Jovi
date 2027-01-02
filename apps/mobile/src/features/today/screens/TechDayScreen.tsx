// Today in the new look for someone who works jobs and runs no business (B900, design/v4/servlex-look/5-offers.webp):
// where they are, the day in three numbers, the jobs they can take, then their own by day.
import { DEFAULT_LOCALE, formatLongDay } from "@jovi/shared";
import {
  DayCard,
  DayCardShape,
  DayNumbers,
  FormNote,
  LoadingRows,
  StepGroup,
  space,
} from "@jovi/ui";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { useDayOnPage } from "../../appearance";
import type { useSignedIn } from "../../auth";
import { DaySteps, hasSwipes, QuietCard } from "../../board";
import { DoNowDialog, type NowJob } from "../../do-now";
import { MyScheduleRow } from "../../my-schedule";
import { UnfinishedJobs } from "../../new-job";
import { NotificationsBell, useAskAfterJoining } from "../../notifications";
import { useDayIsReady } from "../../opening";
import { BusinessesLeftOutNotice, ReadNote, TabScreen } from "../../shell";
import { PendingJoin, usePendingJoin } from "../../team";
import {
  NotTaking,
  OffersToTake,
  OfferToast,
  OutboxBar,
  type TechDay,
  type TechPress,
  useJobMoves,
} from "../../tech-job";
import { MyThanks } from "../../thanks";
import { useSwipeHint } from "../hooks/use-swipe-hint";
import { useTechDayLook } from "../hooks/use-tech-day-look";
import { useTechPress } from "../hooks/use-tech-press";

export function TechDayScreen({
  signedIn,
}: {
  signedIn: NonNullable<ReturnType<typeof useSignedIn>>;
}) {
  const own = useTechDayLook(signedIn);
  const { accepts, day, isQuiet, quiet, shown, tech } = own;
  useDayIsReady(Boolean(day) || Boolean(tech.problem));
  const join = usePendingJoin();
  useAskAfterJoining(join.isOpen);
  const [doingNow, setDoingNow] = useState<NowJob | null>(null);
  const { move, movingId, view: moveView } = useJobMoves();
  const { press, problem } = useTechPress(setDoingNow, move);
  const hint = useSwipeHint("techDay.swipeHint", day?.groups.some(hasSwipes) ?? false);
  // The mascot stands in the page here, so the picture behind it never has him.
  useDayOnPage({ jobs: null, hasMascot: isQuiet });

  return (
    <>
      <TabScreen
        tab="today"
        over={formatLongDay(own.today, DEFAULT_LOCALE)}
        titleAction={<NotificationsBell />}
        notice={<BusinessesLeftOutNotice />}
      >
        {shown.note ? <ReadNote {...shown.note} /> : null}
        {day ? <Head day={day} onPress={press} /> : null}
        {!day && shown.hasNextJobRead ? <NoDay tech={tech} /> : null}
        {/* Under the one blue card: what waits on this phone, and what the API refused (B958). */}
        <OutboxBar works={tech.read?.works} jobs={tech.read?.schedule} />
        <NotTaking rows={own.switches} />
        {moveView}
        {problem ? <FormNote tone="error">{problem}</FormNote> : null}
        {quiet ? <QuietCard {...quiet} /> : null}
        <UnfinishedJobs />
        {accepts ? <OffersToTake offers={shown.offers} /> : null}
        <MyThanks timeZone={own.timeZone} />
        {day ? (
          <DaySteps
            groups={day.groups}
            onPress={press}
            hint={hint}
            onSwiped={hint?.onDone}
            movingId={movingId}
          />
        ) : null}
        <MyScheduleRow earlier={tech.earlier} />
      </TabScreen>
      <OfferToast rail={own.offers.rail} />
      <PendingJoin {...join} />
      {doingNow ? <DoNowDialog job={doingNow} onClose={() => setDoingNow(null)} /> : null}
    </>
  );
}

function Head({
  day: { card, progress, numbers },
  onPress,
}: {
  day: TechDay;
  onPress: (press: TechPress) => void;
}) {
  const action = card?.action;
  return (
    <>
      {card ? (
        <DayCard
          progress={progress}
          title={card.title}
          line={card.line}
          action={
            action
              ? {
                  label: action.label,
                  spoken: action.spoken,
                  onPress: () => onPress(action.press),
                }
              : undefined
          }
        />
      ) : null}
      {numbers.length > 0 ? <DayNumbers items={numbers} /> : null}
    </>
  );
}

/** The schedule is on its way, or can't be read. */
function NoDay({ tech: { problem, refetch } }: Pick<ReturnType<typeof useTechDayLook>, "tech">) {
  if (problem) {
    return <ReadNote text={problem.title} retry={{ label: problem.action, onPress: refetch }} />;
  }
  return (
    <View accessible aria-busy aria-label={t("techToday.loading")} style={styles.loading}>
      <DayCardShape />
      <StepGroup title={t("techDay.later")}>
        <LoadingRows rows={2} />
      </StepGroup>
    </View>
  );
}

const styles = StyleSheet.create({ loading: { gap: space.lg } });

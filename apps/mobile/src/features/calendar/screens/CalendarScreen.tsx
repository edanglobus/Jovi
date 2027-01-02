// The owner's calendar (B506, design/v4/calendar-customers/phone-calendar.png): a week strip, the techs and one
// day as a list. What it says is in ../day-list.ts, what it asks in ../calendar-read.ts.
import { type BusinessActions, businessClock, type CalendarJob } from "@jovi/shared";
import {
  Button,
  DayDots,
  FilterChips,
  FormNote,
  IconButton,
  NewGroups,
  StateCard,
  space,
} from "@jovi/ui";
import { type Href, useRouter } from "expo-router";
import { type ReactNode, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { BackPage, NotLoaded, titleLine, useBusinessNames, useTabBarRoom } from "../../shell";
import { useTimeOff } from "../../team";
import { backToToday, businessChips, moveWeek, pickBusiness, pickDay, pickTech } from "../calendar";
import { type CalendarState, pageParts, stateWords } from "../calendar-read";
import { DoneLine } from "../components/DoneLine";
import { EmptyDay } from "../components/EmptyDay";
import { GridPage } from "../components/GridPage";
import { JobCard } from "../components/JobCard";
import { NowLine } from "../components/NowLine";
import { TechBoard } from "../components/TechBoard";
import { WeekStrip } from "../components/WeekStrip";
import { dotDays, gridTitle } from "../day-grid";
import {
  addSlot,
  type DayView,
  dayBoard,
  dayRows,
  dayTitle,
  emptyDay,
  techChips,
  weekStrip,
} from "../day-list";
import { useCalendar } from "../hooks/use-calendar";
import { newJobParams } from "../slot";

interface CalendarScreenProps {
  /** The route a press on a job goes to, as from Jobs; null: nowhere. */
  jobRouteFor: (
    job: CalendarJob,
    businessId: string,
    person: { userId: string; businesses: BusinessActions },
  ) => Href | null;
}

export function CalendarScreen({ jobRouteFor }: CalendarScreenProps) {
  const signedIn = useSignedIn();
  if (!signedIn) return null;
  const { userId, businesses } = signedIn;
  // Another person starts with their own business and day.
  return (
    <CalendarPage key={userId} userId={userId} businesses={businesses} jobRouteFor={jobRouteFor} />
  );
}

function CalendarPage({
  userId,
  businesses,
  jobRouteFor,
}: CalendarScreenProps & { userId: string; businesses: BusinessActions }) {
  const isNewLook = useIsNewLook();
  const { picks, setPicks, state, readAgain, shown } = useCalendar(businesses);
  const businessId = shown.businessId ?? "";
  const { timeOff } = useTimeOff(businessId, businessId ? shown.from : null);
  const view: DayView = {
    ...shown,
    timeOff,
    businessId,
    businesses,
    me: userId,
    techId: picks.techId,
    opens: (job) => jobRouteFor(job, businessId, { userId, businesses }),
  };
  const parts = pageParts(state);
  const chips = businessChips(businesses, picks, useBusinessNames(userId));
  const { title, line } = isNewLook ? gridTitle(view) : dayTitle(view);
  const today = businessClock(view.now, view.timeZone).day;
  const hasStrip = parts.includes("strip");
  const isAtToday = picks.day === null || (view.day === today && view.from === today);
  const move = (step: -1 | 1) => setPicks((now) => moveWeek(now, view, step));

  const pick = (techId: string) => setPicks((now) => pickTech(now, techId));
  const over = (
    <>
      {chips.length > 0 ? (
        <FilterChips
          label={t("calendar.businesses")}
          chips={chips}
          onPress={(id) => setPicks((now) => pickBusiness(now, id))}
        />
      ) : null}
      {hasStrip ? (
        <Days view={view} onPick={(day) => setPicks((now) => pickDay(now, day, view.from))} />
      ) : null}
    </>
  );
  const note = stateWords(state) ? <StateNote state={state} onTryAgain={readAgain} /> : null;

  const page = (
    <BackPage
      isTab
      title={title}
      subtitle={titleLine(line, state === "loading")}
      parent={{ label: t("tabs.jobs"), href: "/jobs" }}
      end={
        hasStrip ? (
          <WeekArrows
            onMove={move}
            onToday={isAtToday ? null : () => setPicks((now) => backToToday(now))}
          />
        ) : null
      }
    >
      {isNewLook ? (
        <GridPage view={parts.includes("day") ? view : null} me={userId} note={note}>
          {over}
        </GridPage>
      ) : (
        <ListPage view={view} parts={parts} over={over} note={note} onPick={pick} />
      )}
    </BackPage>
  );
  return isNewLook ? <NewGroups>{page}</NewGroups> : page;
}

function Days({ view, onPick }: { view: DayView; onPick: (day: string) => void }) {
  return useIsNewLook() ? (
    <DayDots label={t("calendar.weekDays")} days={dotDays(view)} onPick={onPick} />
  ) : (
    <WeekStrip days={weekStrip(view)} onPick={onPick} />
  );
}

/** The page before the new look: the techs and one day as a list. Goes with B920. */
function ListPage({
  view,
  parts,
  over,
  note,
  onPick,
}: {
  view: DayView;
  parts: ReturnType<typeof pageParts>;
  over: ReactNode;
  note: ReactNode;
  onPick: (techId: string) => void;
}) {
  const router = useRouter();
  const bottom = useTabBarRoom();
  return (
    <ScrollView
      style={styles.list}
      contentContainerStyle={[styles.content, { paddingBottom: bottom + space.xxl }]}
    >
      {over}
      {parts.includes("techs") ? <Techs view={view} onPick={onPick} /> : null}
      {note}
      {parts.includes("day") ? (
        <Day key={view.day} view={view} onOpen={(route) => router.push(route)} />
      ) : null}
    </ScrollView>
  );
}

/** The techs with their hours of the day; with nothing to compare, only their names. */
function Techs({ view, onPick }: { view: DayView; onPick: (id: string) => void }) {
  const board = dayBoard(view);
  return board ? (
    <TechBoard board={board} onPick={onPick} />
  ) : (
    <FilterChips label={t("calendar.techs")} chips={techChips(view)} onPress={onPick} />
  );
}

function WeekArrows({
  onMove,
  onToday,
}: {
  onMove: (step: -1 | 1) => void;
  /** Null: today is shown already. */
  onToday: (() => void) | null;
}) {
  return (
    <View style={styles.arrows}>
      {onToday ? (
        <Button size="sm" variant="secondary" onPress={onToday}>
          {t("calendar.backToToday")}
        </Button>
      ) : null}
      <IconButton
        look="bare"
        size={44}
        icon="chevron-back"
        accessibilityLabel={t("calendar.weekBefore")}
        onPress={() => onMove(-1)}
      />
      <IconButton
        look="bare"
        size={44}
        icon="chevron-forward"
        accessibilityLabel={t("calendar.weekAfter")}
        onPress={() => onMove(1)}
      />
    </View>
  );
}

const TONES = { failed: "danger", offline: "warning" } as const;

function StateNote({ state, onTryAgain }: { state: CalendarState; onTryAgain: () => void }) {
  const isNewLook = useIsNewLook();
  const words = stateWords(state);
  if (!words) return null;
  if (isNewLook && state === "failed") {
    return <NotLoaded what={t("notLoaded.calendar")} onRetry={onTryAgain} />;
  }
  if (state === "stale") return <FormNote announce>{words.title}</FormNote>;
  return (
    <StateCard
      inline
      tone={state === "failed" || state === "offline" ? TONES[state] : "neutral"}
      title={words.title}
      body={words.body}
      action={words.tryAgain ? { label: t("calendar.retry"), onPress: onTryAgain } : null}
    />
  );
}

function Day({ view, onOpen }: { view: DayView; onOpen: (route: Href) => void }) {
  const [showsDone, setShowsDone] = useState(false);
  const empty = emptyDay(view);
  if (empty) return <EmptyDay day={empty} onOpen={onOpen} />;
  const slot = addSlot(view);
  return (
    <View style={styles.day}>
      {dayRows(view, showsDone).map((row) => {
        if (row.kind === "now") return <NowLine key="now" time={row.time} />;
        if (row.kind === "job") return <JobCard key={row.id} row={row} onOpen={onOpen} />;
        return <DoneLine key="done" row={row} onPress={() => setShowsDone(!showsDone)} />;
      })}
      {slot ? (
        <Button
          size="md"
          variant="secondary"
          icon="plus"
          style={styles.add}
          onPress={() => onOpen({ pathname: "/new-job", params: newJobParams(slot) })}
        >
          {t("calendar.add")}
        </Button>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Out to the page's edges, so the chips run off them.
  list: { marginHorizontal: -space.lg },
  content: { gap: space.md, paddingHorizontal: space.lg },
  arrows: { flexDirection: "row", alignItems: "center" },
  add: { marginTop: space.sm },
  day: { gap: space.sm },
});

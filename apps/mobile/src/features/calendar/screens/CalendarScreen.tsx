// The owner's calendar (B506, design/v4/calendar-customers/phone-calendar.png): a week strip, the techs and one
// day as a list. What it says is in ../day-list.ts, what it asks in ../calendar-read.ts.
import { type BusinessActions, type CalendarJob, weekStart } from "@jovi/shared";
import { FilterChips, FormNote, IconButton, StateCard, space, TabPage } from "@jovi/ui";
import { type Href, useRouter } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { useBusinessNames } from "../../shell";
import { useTimeOff } from "../../team";
import { businessChips, moveWeek, pickBusiness, pickDay, pickTech } from "../calendar";
import { type CalendarState, pageParts, stateWords } from "../calendar-read";
import { EmptyDay } from "../components/EmptyDay";
import { JobCard } from "../components/JobCard";
import { NowLine } from "../components/NowLine";
import { WeekStrip } from "../components/WeekStrip";
import { type DayView, dayRows, dayTitle, emptyDay, techChips, weekStrip } from "../day-list";
import { useCalendar } from "../hooks/use-calendar";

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
  const router = useRouter();
  const { top, bottom } = useSafeAreaInsets();
  const { picks, setPicks, state, readAgain, shown } = useCalendar(businesses);
  const businessId = shown.businessId ?? "";
  const { timeOff } = useTimeOff(businessId, businessId ? weekStart(shown.day) : null);
  const view: DayView = {
    ...shown,
    timeOff,
    businessId,
    businesses,
    techId: picks.techId,
    opens: (job) => jobRouteFor(job, businessId, { userId, businesses }),
  };
  const parts = pageParts(state);
  const chips = businessChips(businesses, picks, useBusinessNames(userId));
  const { title, line } = dayTitle(view);
  const hasStrip = parts.includes("strip");
  const move = (step: -1 | 1) => setPicks((now) => moveWeek(now, view.day, step));

  return (
    <TabPage
      title={title}
      subtitle={line}
      back={{
        label: t("tabs.jobs"),
        onPress: () => (router.canGoBack() ? router.back() : router.replace("/jobs")),
      }}
      end={hasStrip ? <WeekArrows onMove={move} /> : null}
      topInset={top}
    >
      <ScrollView
        style={styles.list}
        contentContainerStyle={[styles.content, { paddingBottom: bottom + space.xxl }]}
      >
        {chips.length > 0 ? (
          <FilterChips
            label={t("calendar.businesses")}
            chips={chips}
            onPress={(id) => setPicks((now) => pickBusiness(now, id))}
          />
        ) : null}
        {hasStrip ? (
          <WeekStrip
            days={weekStrip(view)}
            onPick={(day) => setPicks((now) => pickDay(now, day))}
          />
        ) : null}
        {parts.includes("techs") ? (
          <FilterChips
            label={t("calendar.techs")}
            chips={techChips(view)}
            onPress={(id) => setPicks((now) => pickTech(now, id))}
          />
        ) : null}
        <StateNote state={state} onTryAgain={readAgain} />
        {parts.includes("day") ? <Day view={view} onOpen={(route) => router.push(route)} /> : null}
      </ScrollView>
    </TabPage>
  );
}

function WeekArrows({ onMove }: { onMove: (step: -1 | 1) => void }) {
  return (
    <View style={styles.arrows}>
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
  const words = stateWords(state);
  if (!words) return null;
  if (state === "stale") return <FormNote announce>{words.title}</FormNote>;
  return (
    <StateCard
      inline
      tone={state === "failed" || state === "offline" ? TONES[state] : "neutral"}
      title={words.title}
      body={words.body}
      action={
        words.tryAgain
          ? { label: t("calendar.retry"), onPress: onTryAgain, variant: "accent" }
          : null
      }
    />
  );
}

function Day({ view, onOpen }: { view: DayView; onOpen: (route: Href) => void }) {
  const empty = emptyDay(view);
  if (empty) return <EmptyDay day={empty} onOpen={onOpen} />;
  return (
    <View style={styles.day}>
      {dayRows(view).map((row) =>
        row.kind === "now" ? (
          <NowLine key="now" time={row.time} />
        ) : (
          <JobCard key={row.id} row={row} onOpen={onOpen} />
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Out to the page's edges, so the chips run off them.
  list: { marginHorizontal: -space.lg },
  content: { gap: space.md, paddingHorizontal: space.lg },
  arrows: { flexDirection: "row" },
  day: { gap: space.sm },
});

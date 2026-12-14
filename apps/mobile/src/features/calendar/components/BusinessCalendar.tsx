// One business's calendar (design Calendar, states Calendar): Day or Week, with loading, failed,
// offline and empty states. A failed reload keeps the last read unless access is gone.
import { Button, colors, radius, space, textStyles } from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { businessClock, type CalendarView, isEmptyCalendar, nowLine } from "../calendar";
import { useCalendar } from "../hooks/use-calendar";
import { DayGrid } from "./DayGrid";
import { WeekGrid } from "./WeekGrid";

export function BusinessCalendar({
  businessId,
  view,
  day,
  onOpenDay,
}: {
  businessId: string;
  view: CalendarView;
  day: string;
  onOpenDay: (day: string) => void;
}) {
  const { calendar, state } = useCalendar(businessId, view, day);

  if (state !== "ready" || !calendar.data) {
    if (state === "loading") {
      return (
        <View style={styles.card}>
          <Text style={styles.muted}>{t("calendar.loading")}</Text>
        </View>
      );
    }
    const offline = state === "offline";
    return (
      <View style={[styles.card, offline ? styles.offline : styles.failed]}>
        <Text style={styles.headline}>
          {offline ? t("calendar.offline") : t("calendar.failed")}
        </Text>
        <Text style={styles.muted}>
          {offline ? t("calendar.offlineBody") : t("calendar.failedBody")}
        </Text>
        <Button
          variant="accent"
          label={offline ? t("calendar.checkConnection") : t("calendar.retry")}
          onPress={() => void calendar.refetch()}
        />
      </View>
    );
  }

  const data = calendar.data;
  // The now line moves with each read (every 15 s).
  const now = new Date(calendar.dataUpdatedAt);
  return (
    <View style={styles.box}>
      {isEmptyCalendar(data) ? <Text style={styles.muted}>{t("calendar.empty")}</Text> : null}
      {view === "day" ? (
        <DayGrid calendar={data} nowMinute={nowLine(now, data.from, data.timeZone)} />
      ) : (
        <WeekGrid
          calendar={data}
          today={todayOf(now, data.timeZone)}
          nowMinute={nowOfWeek(now, data.timeZone)}
          onOpenDay={onOpenDay}
        />
      )}
    </View>
  );
}

const todayOf = (now: Date, timeZone: string) => businessClock(now, timeZone).day;
const nowOfWeek = (now: Date, timeZone: string) => businessClock(now, timeZone).minute;

const styles = StyleSheet.create({
  box: { gap: space.sm },
  card: {
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
  },
  failed: { backgroundColor: colors.dangerSoft },
  offline: { backgroundColor: colors.warningSoft },
  headline: { ...textStyles.headline, color: colors.ink },
  muted: { ...textStyles.callout, color: colors.inkMuted },
});

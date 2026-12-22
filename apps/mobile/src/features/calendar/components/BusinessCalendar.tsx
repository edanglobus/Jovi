// One business's calendar (design Calendar, states Calendar): Day or Week, with loading, failed,
// offline and empty states. A failed reload keeps the last read unless access is gone.
import { LegacyButton as Button, colors, radius, space, textStyles } from "@jovi/ui";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { businessClock, type CalendarView, isEmptyCalendar, nowLine } from "../calendar";
import { useCalendar } from "../hooks/use-calendar";
import { newJobParams, type Slot, slotFromTap } from "../slot";
import { DayGrid } from "./DayGrid";
import { SlotSheet } from "./SlotSheet";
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
  const actions = useSignedIn()?.businesses[businessId] ?? [];
  const [slot, setSlot] = useState<Slot | null>(null);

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
        <DayGrid
          calendar={data}
          nowMinute={nowLine(now, data.from, data.timeZone)}
          onTapSlot={(techId, minute) =>
            setSlot(
              slotFromTap({ calendar: data, businessId, techId, minute, now: new Date(), actions }),
            )
          }
        />
      ) : (
        <WeekGrid
          calendar={data}
          today={todayOf(now, data.timeZone)}
          nowMinute={nowOfWeek(now, data.timeZone)}
          onOpenDay={onOpenDay}
        />
      )}
      <SlotSheet
        slot={slot}
        now={new Date()}
        timeZone={data.timeZone}
        onClose={() => setSlot(null)}
        onReview={(picked) => {
          setSlot(null);
          router.push({ pathname: "/new-job", params: newJobParams(picked) });
        }}
      />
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

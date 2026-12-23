// Today's Calendar view for someone who sees every job: the day or week, arrows, Day / Week, the
// legend, then one calendar per such business (ADR 0010).
import { colors, IconButton, radius, space, textStyles } from "@jovi/ui";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { useTabBarRoom } from "../../shell";
import {
  businessClock,
  type CalendarView,
  calendarRequest,
  dayTitle,
  shiftDay,
  weekTitle,
} from "../calendar";
import { BusinessCalendar } from "./BusinessCalendar";
import { legend, looks } from "./looks";

// The first day shown is the phone's today; each business's blocks still follow its own zone.
const phoneToday = () =>
  businessClock(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone).day;

export function OwnerCalendars({ businessIds }: { businessIds: readonly string[] }) {
  const room = useTabBarRoom();
  const [view, setView] = useState<CalendarView>("day");
  const [day, setDay] = useState(phoneToday);
  const title = view === "day" ? dayTitle(day) : weekTitle(calendarRequest("week", day).from);

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingBottom: room + space.xxl }]}
    >
      <View style={styles.bar}>
        <IconButton
          icon="chevron-back"
          size={36}
          accessibilityLabel={t("calendar.back")}
          onPress={() => setDay(shiftDay(day, view, -1))}
        />
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        <View style={styles.flip}>
          <IconButton
            icon="chevron-back"
            size={36}
            accessibilityLabel={t("calendar.ahead")}
            onPress={() => setDay(shiftDay(day, view, 1))}
          />
        </View>
        <View style={styles.spacer} />
        {(["day", "week"] as const).map((option) => (
          <Pressable
            key={option}
            accessibilityRole="button"
            accessibilityState={{ selected: option === view }}
            onPress={() => setView(option)}
            style={[styles.pill, option === view && styles.pillOn]}
          >
            <Text style={[styles.pillText, option === view && styles.pillTextOn]}>
              {t(`calendar.${option}`)}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.legend}>
        {legend.map((look) => (
          <View key={look} style={styles.legendItem}>
            <View
              style={[
                styles.swatch,
                {
                  backgroundColor: looks[look].fill,
                  borderColor: looks[look].edge,
                  borderStyle: looks[look].dashed ? "dashed" : "solid",
                },
              ]}
            />
            <Text style={styles.legendText}>{t(`calendar.look.${look}`)}</Text>
          </View>
        ))}
      </View>
      {businessIds.map((id) => (
        <BusinessCalendar
          key={id}
          businessId={id}
          view={view}
          day={day}
          onOpenDay={(opened) => {
            setDay(opened);
            setView("day");
          }}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { gap: space.lg },
  bar: { flexDirection: "row", alignItems: "center", gap: space.sm },
  title: { ...textStyles.headline, color: colors.ink },
  // The only chevron drawn so far points back; turned around, it points ahead.
  flip: { transform: [{ scaleX: -1 }] },
  spacer: { flex: 1 },
  pill: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: space.lg,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
  },
  pillOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  pillText: { ...textStyles.callout, color: colors.ink },
  pillTextOn: { color: colors.accent },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
  legendItem: { flexDirection: "row", alignItems: "center", gap: space.xs },
  swatch: { width: 14, height: 14, borderRadius: 4, borderWidth: 1 },
  legendText: { ...textStyles.footnote, color: colors.inkMuted },
});

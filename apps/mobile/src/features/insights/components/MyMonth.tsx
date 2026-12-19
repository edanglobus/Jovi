// Tech "My month" (B144, design earnings-my-month-default): You earned, Best days and Earnings by
// job type (B236 removed the B159 goal ring). The API decides the numbers; insights.ts turns them
// into text and bar lengths.
import type { MonthInsights, MyMonth as MyMonthNumbers } from "@jovi/shared";
import { colors, radius, space, textStyles } from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { myMonthBestDays, myMonthJobTypes, myMonthLine } from "../insights";

export function MyMonth({ month, mine }: { month: MonthInsights; mine: MyMonthNumbers }) {
  return (
    <View style={styles.stack}>
      <Earned month={month} />
      <BestDays days={mine.bestDays} />
      {mine.byJobType.length > 0 ? <JobTypes rows={mine.byJobType} /> : null}
    </View>
  );
}

function Earned({ month }: { month: MonthInsights }) {
  const { earned, change, rest } = myMonthLine(month);
  return (
    <View style={styles.hero} accessible>
      <Text style={styles.muted}>{t("insights.youEarned")}</Text>
      <Text style={styles.earned}>{earned}</Text>
      <Text style={styles.subhead}>
        {change ? (
          <>
            <Text style={change.danger ? styles.danger : null}>{change.text}</Text>
            {" · "}
          </>
        ) : null}
        {rest}
      </Text>
    </View>
  );
}

// Bars are plain Views: no chart library for 7 bars.
const BAR_HEIGHT = 96;

function BestDays({ days }: { days: number[] }) {
  const { bars, subtitle } = myMonthBestDays(days);
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.headline}>
        {t("insights.bestDays")}
      </Text>
      {subtitle ? <Text style={styles.muted}>{subtitle}</Text> : null}
      <View style={styles.days}>
        {bars.map((bar, index) => (
          <View
            // biome-ignore lint/suspicious/noArrayIndexKey: always 7 days, Monday first
            key={index}
            style={styles.day}
            accessible
            accessibilityLabel={t("insights.dayBar", { day: bar.day, amount: bar.value })}
          >
            <View style={styles.dayTrack}>
              <View
                style={[
                  styles.dayBar,
                  {
                    height: Math.max(space.sm, bar.ratio * BAR_HEIGHT),
                    backgroundColor: bar.highlighted ? colors.accent : colors.separator,
                  },
                ]}
              />
            </View>
            <Text style={[styles.caption, bar.highlighted ? styles.strong : null]}>
              {bar.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function JobTypes({ rows }: { rows: MyMonthNumbers["byJobType"] }) {
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.headline}>
        {t("insights.byJobType")}
      </Text>
      {myMonthJobTypes(rows).map((row) => (
        <View key={row.key} style={styles.typeRow} accessible>
          <View style={styles.typeText}>
            <Text style={styles.body}>{row.name}</Text>
            <Text style={styles.body}>{row.value}</Text>
          </View>
          <View style={styles.typeTrack}>
            <View style={[styles.typeBar, { width: `${row.ratio * 100}%` }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  hero: { gap: space.xs },
  earned: { ...textStyles.numberXl, color: colors.ink },
  card: {
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
  },
  days: { flexDirection: "row", justifyContent: "space-between", paddingTop: space.md },
  day: { alignItems: "center", gap: space.sm, flex: 1 },
  dayTrack: { height: BAR_HEIGHT, justifyContent: "flex-end" },
  dayBar: { width: space.xxxl, borderRadius: radius.sm },
  typeRow: { gap: space.xs, paddingTop: space.sm },
  typeText: { flexDirection: "row", justifyContent: "space-between" },
  typeTrack: { height: space.xs, borderRadius: radius.full, backgroundColor: colors.soft },
  typeBar: { height: space.xs, borderRadius: radius.full, backgroundColor: colors.accent },
  headline: { ...textStyles.headline, color: colors.ink },
  body: { ...textStyles.body, color: colors.ink },
  subhead: { ...textStyles.subhead, color: colors.inkMuted },
  danger: { color: colors.danger },
  caption: { ...textStyles.caption, color: colors.inkMuted },
  strong: { color: colors.ink, fontWeight: "600" },
  muted: { ...textStyles.callout, color: colors.inkMuted },
});

// Job / Canceled by owner / Default (design new-settle-ups-job-share-and-give-backs, B244): what
// was canceled, by whom and why, and that no money moves. Words come from ../canceled.ts.
import { type CanceledJob as CanceledJobData, DEFAULT_LOCALE } from "@jovi/shared";
import { LegacyButton as Button, colors, radius, space, textStyles } from "@jovi/ui";
import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { canceledView } from "../canceled";

// The phone's zone, as OfferScreen: "Today" is the tech's today.
const zone = { locale: DEFAULT_LOCALE, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };

export function CanceledJob({ job }: { job: CanceledJobData }) {
  const view = canceledView(job, zone, new Date());
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.top}>
        <Text style={styles.muted}>{view.header}</Text>
        <Text accessibilityRole="header" style={styles.title}>
          {view.title}
        </Text>
        <Text style={styles.muted}>{view.meta}</Text>
      </View>
      <View style={[styles.card, styles.danger]} accessible>
        <Text style={styles.mark} importantForAccessibility="no" accessibilityElementsHidden>
          ×
        </Text>
        <View style={styles.cardText}>
          <Text style={styles.headline}>{view.by}</Text>
          <Text style={styles.body}>{view.detail}</Text>
        </View>
      </View>
      <View style={[styles.card, styles.rows]}>
        {view.rows.map((row) => (
          <View key={row.label} style={styles.row} accessible>
            <Text style={styles.label}>{row.label}</Text>
            <Text style={styles.value}>{row.value}</Text>
          </View>
        ))}
      </View>
      <Button
        variant="tinted"
        label={t("techJob.backToToday")}
        onPress={() => router.replace("/today")}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, gap: space.lg, padding: space.lg, backgroundColor: colors.background },
  top: { gap: space.xs },
  title: { ...textStyles.largeTitle, color: colors.ink },
  muted: { ...textStyles.callout, color: colors.inkMuted },
  card: {
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
  },
  danger: { flexDirection: "row", gap: space.md, backgroundColor: colors.dangerSoft },
  mark: { ...textStyles.headline, color: colors.danger },
  cardText: { flex: 1, gap: space.xs },
  headline: { ...textStyles.headline, color: colors.ink },
  body: { ...textStyles.callout, color: colors.ink },
  rows: { gap: space.md },
  row: { flexDirection: "row", justifyContent: "space-between", gap: space.md },
  label: { ...textStyles.callout, color: colors.inkMuted },
  value: { ...textStyles.callout, color: colors.ink, fontWeight: "600", flexShrink: 1 },
});

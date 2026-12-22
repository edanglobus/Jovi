// Loading, empty, failed and offline (design states-today: My schedule / Empty, Loading, Error, Offline).
// The card itself is StateCard from @jovi/ui; this file picks the schedule's words.
import { LegacyButton as Button, colors, radius, StateCard, space, textStyles } from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";

export type CardState = "loading" | "empty" | "failed" | "offline";

const looks = {
  loading: { tone: "neutral", title: "mySchedule.loading", body: null, action: null },
  empty: {
    tone: "neutral",
    title: "mySchedule.empty",
    body: "mySchedule.emptyBody",
    action: null,
  },
  failed: {
    tone: "danger",
    title: "mySchedule.failed",
    body: "mySchedule.failedBody",
    action: "mySchedule.retry",
  },
  offline: {
    tone: "warning",
    title: "mySchedule.offline",
    body: "mySchedule.offlineBody",
    action: "mySchedule.checkConnection",
  },
} as const;

/** The schedule's words on the shared card. `inline`: inside the agenda's scroll (under the chips). */
export function ScheduleStateCard({
  state,
  onRetry,
  inline = false,
}: {
  state: CardState;
  onRetry: () => void;
  inline?: boolean;
}) {
  const look = looks[state];
  const card = (
    <StateCard
      inline={inline}
      tone={look.tone}
      title={t(look.title)}
      body={look.body ? t(look.body) : null}
      action={look.action ? { label: t(look.action), onPress: onRetry } : null}
    />
  );
  return inline ? card : <View style={styles.wrap}>{card}</View>;
}

/** Offline over the last read (shape.md): the agenda stays below. */
export function OfflineNote({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={[styles.card, { backgroundColor: colors.warningSoft }]}>
      <Text style={styles.headline}>{t("mySchedule.offline")}</Text>
      <Text style={styles.muted}>{t("mySchedule.offlineBody")}</Text>
      <Button variant="tinted" label={t("mySchedule.checkConnection")} onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: space.lg },
  card: {
    gap: space.md,
    padding: space.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
  },
  headline: { ...textStyles.headline, color: colors.ink },
  muted: { ...textStyles.callout, color: colors.inkMuted },
});

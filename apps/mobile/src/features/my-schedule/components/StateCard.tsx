// Loading, empty, failed and offline (design states-today: My schedule / Empty, Loading, Error, Offline).
import { Button, colors, radius, space, textStyles } from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";

export type CardState = "loading" | "empty" | "failed" | "offline";

const looks = {
  loading: { fill: colors.surface, title: "mySchedule.loading", body: null, action: null },
  empty: {
    fill: colors.surface,
    title: "mySchedule.empty",
    body: "mySchedule.emptyBody",
    action: null,
  },
  failed: {
    fill: colors.dangerSoft,
    title: "mySchedule.failed",
    body: "mySchedule.failedBody",
    action: "mySchedule.retry",
  },
  offline: {
    fill: colors.warningSoft,
    title: "mySchedule.offline",
    body: "mySchedule.offlineBody",
    action: "mySchedule.checkConnection",
  },
} as const;

/** `inline`: inside the agenda's scroll (under the chips), so no own padding or fill. */
export function StateCard({
  state,
  onRetry,
  inline = false,
}: {
  state: CardState;
  onRetry: () => void;
  inline?: boolean;
}) {
  const look = looks[state];
  return (
    <View style={inline ? styles.inline : styles.wrap}>
      <View style={[styles.card, { backgroundColor: look.fill }]} accessible>
        <Text style={state === "loading" ? styles.muted : styles.headline}>{t(look.title)}</Text>
        {look.body ? <Text style={styles.muted}>{t(look.body)}</Text> : null}
      </View>
      {look.action ? <Button variant="primary" label={t(look.action)} onPress={onRetry} /> : null}
    </View>
  );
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
  wrap: { flex: 1, justifyContent: "space-between", gap: space.lg, padding: space.lg },
  inline: { gap: space.lg },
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

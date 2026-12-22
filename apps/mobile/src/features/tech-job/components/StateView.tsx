// Loading, failed and offline for the tech job screens (features.md: every screen has them).
import { LegacyButton as Button, colors, space, textStyles } from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import type { ScreenState } from "../screen-state";

export function StateView({
  state,
  onRetry,
}: {
  state: Exclude<ScreenState, "ready" | "gone">;
  onRetry: () => void;
}) {
  if (state === "loading") {
    return (
      <View style={styles.box}>
        <Text style={styles.muted}>{t("techJob.loading")}</Text>
      </View>
    );
  }
  return (
    <View style={styles.box}>
      <Text style={styles.muted}>
        {state === "offline" ? t("techJob.offline") : t("techJob.failed")}
      </Text>
      <Button variant="tinted" label={t("techJob.retry")} onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.lg },
  muted: { ...textStyles.callout, color: colors.inkMuted, textAlign: "center" },
});

// Loading, failed and offline for the tech job screens (features.md: every screen has them).
import { Button, colors, space, textStyles } from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { isOffline } from "../../auth";

export function StateView({
  pending,
  error,
  onRetry,
}: {
  pending: boolean;
  error: unknown;
  onRetry: () => void;
}) {
  if (pending) {
    return (
      <View style={styles.box}>
        <Text style={styles.muted}>{t("techJob.loading")}</Text>
      </View>
    );
  }
  return (
    <View style={styles.box}>
      <Text style={styles.muted}>
        {isOffline(error) ? t("techJob.offline") : t("techJob.failed")}
      </Text>
      <Button variant="tinted" label={t("techJob.retry")} onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.lg },
  muted: { ...textStyles.callout, color: colors.inkMuted, textAlign: "center" },
});

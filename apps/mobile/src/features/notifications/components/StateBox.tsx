// Loading, empty, failed and offline (states designs: onboarding-and-login-notifications-*).
import { LegacyButton as Button, colors, space, textStyles } from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";

export function StateBox({
  state,
  onRetry,
}: {
  state: "loading" | "failed" | "offline" | "empty";
  onRetry: () => void;
}) {
  return (
    <View style={styles.box}>
      <Text style={state === "empty" ? styles.headline : styles.muted}>
        {t(`notifications.${state}`)}
      </Text>
      {state === "empty" ? <Text style={styles.muted}>{t("notifications.emptyBody")}</Text> : null}
      {state === "failed" || state === "offline" ? (
        <Button variant="tinted" label={t("notifications.retry")} onPress={onRetry} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: space.lg,
    padding: space.lg,
  },
  headline: { ...textStyles.headline, color: colors.ink, textAlign: "center" },
  muted: { ...textStyles.callout, color: colors.inkMuted, textAlign: "center" },
});

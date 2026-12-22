// A full-screen message with a way back to Today (no header on these screens).
import { LegacyButton as Button, colors, space, textStyles } from "@jovi/ui";
import { router } from "expo-router";
import { StyleSheet, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";

export function Message({ title, body }: { title: string; body?: string | null }) {
  return (
    <SafeAreaView style={styles.screen}>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {body ? <Text style={styles.body}>{body}</Text> : null}
      <Button
        variant="tinted"
        label={t("techJob.backToToday")}
        onPress={() => router.replace("/today")}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: space.md,
    padding: space.lg,
    backgroundColor: colors.background,
  },
  title: { ...textStyles.headline, color: colors.ink, textAlign: "center" },
  body: { ...textStyles.callout, color: colors.inkMuted, textAlign: "center" },
});

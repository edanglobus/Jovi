// "Don't miss a job" (design 20:685): explains before the phone's ask. Only "Turn on
// notifications" asks; both buttons close it. A yes saves the push token at once (B359).
import { LegacyButton as Button, colors, radius, space, textStyles } from "@jovi/ui";
import { useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { type TextKey, t } from "../../../i18n";
import { phonePermission } from "../hooks/use-phone-permission";
import { pushSignUp } from "../hooks/use-push-sign-up";
import { explainerAnswer } from "../permission";

const points: { mark: string; title: TextKey; body: TextKey }[] = [
  {
    mark: "✓",
    title: "notifications.explainer.lockScreen",
    body: "notifications.explainer.lockScreenBody",
  },
  {
    mark: "•",
    title: "notifications.explainer.onlyJobs",
    body: "notifications.explainer.onlyJobsBody",
  },
];

export function PermissionExplainerScreen() {
  const router = useRouter();
  const answer = async (choice: "turn_on" | "not_now") => {
    if (await explainerAnswer(choice, phonePermission, pushSignUp.signUp)) router.back();
  };
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.top}>
        <Text accessibilityRole="header" style={styles.title}>
          {t("notifications.explainer.title")}
        </Text>
        <Text style={styles.body}>{t("notifications.explainer.body")}</Text>
        {points.map((point) => (
          <View key={point.title} style={styles.point}>
            <View style={styles.mark}>
              <Text style={styles.markText}>{point.mark}</Text>
            </View>
            <View style={styles.words}>
              <Text style={styles.pointTitle}>{t(point.title)}</Text>
              <Text style={styles.body}>{t(point.body)}</Text>
            </View>
          </View>
        ))}
      </View>
      <View style={styles.buttons}>
        <Button
          variant="accent"
          label={t("notifications.explainer.turnOn")}
          onPress={() => void answer("turn_on")}
        />
        <Button
          variant="tinted"
          label={t("notifications.explainer.notNow")}
          onPress={() => void answer("not_now")}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: "space-between",
    padding: space.xxl,
    backgroundColor: colors.background,
  },
  top: { gap: space.xl, paddingTop: space.xxxl },
  title: { ...textStyles.title1, color: colors.ink },
  body: { ...textStyles.callout, color: colors.inkMuted },
  point: { flexDirection: "row", alignItems: "center", gap: space.lg },
  mark: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.accentSoft,
  },
  markText: { ...textStyles.headline, color: colors.accent },
  words: { flex: 1, gap: space.xs },
  pointTitle: { ...textStyles.headline, color: colors.ink },
  buttons: { gap: space.sm },
});

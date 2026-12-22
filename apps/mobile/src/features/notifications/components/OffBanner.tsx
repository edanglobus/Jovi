// "Notifications are off" (link to the phone's settings) or "Turn on notifications" (the
// explainer), from the phone's permission. Nothing when allowed or unknown.
import { LegacyButton as Button, colors, radius, space, textStyles } from "@jovi/ui";
import { useRouter } from "expo-router";
import { Linking, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { usePhonePermission } from "../hooks/use-phone-permission";
import { bannerFor } from "../permission";

export function OffBanner() {
  const router = useRouter();
  const banner = bannerFor(usePhonePermission());
  if (!banner) return null;
  const off = banner.action === "openPhoneSettings";
  return (
    <View style={[styles.banner, off ? styles.off : styles.turnOn]} accessibilityRole="alert">
      <Text style={styles.title}>{banner.title}</Text>
      {off ? <Text style={styles.body}>{t("notifications.banner.offBody")}</Text> : null}
      <Button
        variant="tinted"
        size="small"
        label={off ? t("notifications.banner.openSettings") : banner.title}
        onPress={() =>
          off ? void Linking.openSettings() : router.push("/notifications/permission")
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { gap: space.sm, padding: space.lg, borderRadius: radius.lg, marginHorizontal: space.lg },
  off: { backgroundColor: colors.warningSoft },
  turnOn: { backgroundColor: colors.accentSoft },
  title: { ...textStyles.headline, color: colors.ink },
  body: { ...textStyles.callout, color: colors.inkMuted },
});

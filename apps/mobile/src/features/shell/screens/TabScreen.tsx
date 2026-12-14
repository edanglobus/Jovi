import { Button, colors, space, textStyles } from "@jovi/ui";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { signOut } from "../../auth";
import type { AppTab } from "../tabs";

/**
 * A tab before its feature lands (B15, B19, B20): title and an empty state. Me signs out.
 * `action` is a feature's button under the title (Today: New job, B12).
 */
export function TabScreen({ tab, action }: { tab: AppTab; action?: ReactNode }) {
  return (
    <SafeAreaView edges={["top"]} style={styles.screen}>
      <Text accessibilityRole="header" style={styles.title}>
        {t(`tabs.${tab}`)}
      </Text>
      {action}
      <View style={styles.empty}>
        <Text style={styles.emptyTitle}>{t("tabs.soon")}</Text>
        <Text style={styles.emptyBody}>{t("tabs.soonBody")}</Text>
      </View>
      {tab === "me" ? (
        <Button variant="destructive" label={t("me.signOut")} onPress={() => void signOut()} />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, padding: space.xxl, gap: space.xxl },
  title: { ...textStyles.largeTitle, color: colors.ink },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.sm },
  emptyTitle: { ...textStyles.headline, color: colors.ink },
  emptyBody: { ...textStyles.callout, color: colors.inkMuted },
});

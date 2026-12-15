import { Button, colors, space, textStyles } from "@jovi/ui";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { signOut } from "../../auth";
import { OfflineBar } from "../components/OfflineBar";
import type { AppTab } from "../tabs";

/**
 * A tab: title, the offline bar (F15), then a feature's button (`action`, Today: New job, B12), then its content
 * (`children`, Today: a tech's job offers, B15). With no content, the "coming soon" state shows
 * until the tab's feature lands (B19, B20). Me signs out.
 */
export function TabScreen({
  tab,
  action,
  children,
}: {
  tab: AppTab;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <SafeAreaView edges={["top"]} style={styles.screen}>
      <Text accessibilityRole="header" style={styles.title}>
        {t(`tabs.${tab}`)}
      </Text>
      <OfflineBar />
      {action}
      {children ?? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>{t("tabs.soon")}</Text>
          <Text style={styles.emptyBody}>{t("tabs.soonBody")}</Text>
        </View>
      )}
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

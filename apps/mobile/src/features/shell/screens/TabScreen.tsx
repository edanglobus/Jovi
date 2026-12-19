import { Button, colors, space, textStyles } from "@jovi/ui";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { OfflineBar } from "../components/OfflineBar";
import { SignOutDialog } from "../components/SignOutDialog";
import { useSignOut } from "../hooks/use-sign-out";
import type { AppTab } from "../tabs";

/**
 * A tab: title, with a feature's button on its row (`titleAction`, Jobs: Saved sets, B199), the
 * offline bar (F15), then a feature's button (`action`, Today: New job, B12), then its content
 * (`children`, Today: a tech's job offers, B15). With no content, the "coming soon" state shows
 * until the tab's feature lands (B19, B20). Me signs out, with a warning while changes wait (B243).
 */
export function TabScreen({
  tab,
  titleAction,
  action,
  children,
}: {
  tab: AppTab;
  titleAction?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <SafeAreaView edges={["top"]} style={styles.screen}>
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" style={styles.title}>
          {t(`tabs.${tab}`)}
        </Text>
        {titleAction}
      </View>
      <OfflineBar />
      {action}
      {children ?? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>{t("tabs.soon")}</Text>
          <Text style={styles.emptyBody}>{t("tabs.soonBody")}</Text>
        </View>
      )}
      {tab === "me" ? <SignOutButton /> : null}
    </SafeAreaView>
  );
}

function SignOutButton() {
  const { warning, busy, signOut, stay, drop } = useSignOut();
  return (
    <>
      <Button variant="destructive" label={t("me.signOut")} loading={busy} onPress={signOut} />
      <SignOutDialog warning={warning} busy={busy} onStay={stay} onDrop={drop} />
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, padding: space.xxl, gap: space.xxl },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { ...textStyles.largeTitle, color: colors.ink },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.sm },
  emptyTitle: { ...textStyles.headline, color: colors.ink },
  emptyBody: { ...textStyles.callout, color: colors.inkMuted },
});

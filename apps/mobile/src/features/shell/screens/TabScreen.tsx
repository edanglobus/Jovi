import { LegacyButton as Button, colors, Dialog, space, TabPage, textStyles } from "@jovi/ui";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { AppLogo } from "../../brand";
import { OfflineBar } from "../components/OfflineBar";
import { useSignOut } from "../hooks/use-sign-out";
import { useTabBarRoom } from "../hooks/use-tab-bar-room";
import type { AppTab } from "../tabs";

/**
 * A tab: title (Today, the first tab, leads with the app icon), with a feature's button on its
 * row (`titleAction`, Jobs: Saved sets, B199), a notice (`notice`, Today: businesses left out,
 * B154), the offline bar (F15), then a feature's button (`action`, Jobs: Customers), then its
 * content (`children`, Today: a tech's job offers, B15). `scroll` scrolls the content and keeps the
 * tab bar's room under it; content that scrolls itself leaves it out and uses `useTabBarRoom`. With
 * no content, the "coming soon" state shows until the tab's feature lands (B19, B20). Me always
 * scrolls and signs out at the end, with a warning while changes wait (B243).
 */
export function TabScreen({
  tab,
  subtitle,
  titleAction,
  notice,
  action,
  scroll = false,
  children,
}: {
  tab: AppTab;
  subtitle?: string;
  titleAction?: ReactNode;
  notice?: ReactNode;
  action?: ReactNode;
  scroll?: boolean;
  children?: ReactNode;
}) {
  const { top } = useSafeAreaInsets();
  const room = useTabBarRoom();
  return (
    <TabPage
      title={t(`tabs.${tab}`)}
      subtitle={subtitle}
      start={tab === "today" ? <AppLogo collapsed /> : null}
      end={titleAction}
      topInset={top}
    >
      {notice}
      <OfflineBar />
      {action}
      {scroll || tab === "me" ? (
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: room + space.xxl }]}>
          {children}
          {tab === "me" ? <SignOutButton /> : null}
        </ScrollView>
      ) : (
        (children ?? <ComingSoon room={room} />)
      )}
    </TabPage>
  );
}

function ComingSoon({ room }: { room: number }) {
  return (
    <View style={[styles.empty, { paddingBottom: room }]}>
      <Text style={styles.emptyTitle}>{t("tabs.soon")}</Text>
      <Text style={styles.emptyBody}>{t("tabs.soonBody")}</Text>
    </View>
  );
}

function SignOutButton() {
  const { warning, busy, signOut, stay, drop } = useSignOut();
  return (
    <>
      <Button variant="destructive" label={t("me.signOut")} loading={busy} onPress={signOut} />
      {/* Staying is the main button, dropping is red text (design me-sign-out-unsent-changes). */}
      <Dialog
        visible={warning !== null}
        title={warning?.title ?? ""}
        body={warning?.body ?? ""}
        main={{ label: warning?.stay ?? "", disabled: busy, onPress: stay }}
        second={{ label: warning?.drop ?? "", disabled: busy, danger: true, onPress: drop }}
        onClose={stay}
      />
    </>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.lg },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.sm },
  emptyTitle: { ...textStyles.headline, color: colors.ink },
  emptyBody: { ...textStyles.callout, color: colors.inkMuted },
});

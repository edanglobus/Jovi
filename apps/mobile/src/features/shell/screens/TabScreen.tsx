import { tokens } from "@jovi/shared";
import { Button, Dialog, EmptyRow, GroupCard, TabPage, type TabPageProps } from "@jovi/ui";
import type { ReactNode } from "react";
import { ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { AppLogo } from "../../brand";
import { OfflineBar } from "../components/OfflineBar";
import { useSignOut } from "../hooks/use-sign-out";
import { useTabBarRoom } from "../hooks/use-tab-bar-room";
import type { AppTab } from "../tabs";

/**
 * A tab: title (Today, the first tab, leads with the app icon), with a feature's button on its
 * row (`titleAction`), a notice (`notice`, Today: businesses left out, B154), the offline bar (F15),
 * then its content (`children`, Today: a tech's job offers, B15). `scroll` scrolls the content and
 * keeps the tab bar's room under it; content that scrolls itself leaves it out and uses
 * `useTabBarRoom`. `backdrop` is behind the title (Today: the street, B676). With no content, the "coming soon" state shows until the tab's feature lands
 * (B19, B20). Me always scrolls and signs out at the end, with a warning while changes wait (B243).
 */
export function TabScreen({
  tab,
  title,
  subtitle,
  titleAction,
  notice,
  scroll = false,
  backdrop,
  children,
}: {
  tab: AppTab;
  /** In place of the tab's own name. */
  title?: string;
  subtitle?: string;
  titleAction?: ReactNode;
  notice?: ReactNode;
  scroll?: boolean;
  backdrop?: TabPageProps["backdrop"] | undefined;
  children?: ReactNode;
}) {
  const { top } = useSafeAreaInsets();
  const room = useTabBarRoom();
  return (
    <TabPage
      title={title ?? t(`tabs.${tab}`)}
      subtitle={subtitle}
      start={tab === "today" ? <AppLogo collapsed /> : null}
      end={titleAction}
      topInset={top}
      {...(backdrop ? { backdrop } : {})}
    >
      {notice}
      <OfflineBar />
      {scroll || tab === "me" ? (
        <ScrollView
          contentContainerStyle={{ gap: tokens.space[4], paddingBottom: room + tokens.space[6] }}
        >
          {children}
          {tab === "me" ? <SignOutButton /> : null}
        </ScrollView>
      ) : (
        (children ?? (
          <GroupCard>
            <EmptyRow icon="clock" title={t("tabs.soon")} body={t("tabs.soonBody")} />
          </GroupCard>
        ))
      )}
    </TabPage>
  );
}

function SignOutButton() {
  const { warning, busy, signOut, stay, drop } = useSignOut();
  return (
    <>
      <Button variant="secondary" loading={busy} onPress={signOut}>
        {t("me.signOut")}
      </Button>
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

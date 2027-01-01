import { tokens } from "@jovi/shared";
import { Button, closeSwipedRow, Dialog, EmptyRow, GroupCard, TabPage } from "@jovi/ui";
import type { ReactNode } from "react";
import { ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook, usePageBackground } from "../../appearance";
import { AppLogo } from "../../brand";
import { OfflineBar } from "../components/OfflineBar";
import { useSignOut } from "../hooks/use-sign-out";
import { useTabBarRoom } from "../hooks/use-tab-bar-room";
import { TabHeadContext } from "../hooks/use-tab-head";
import type { AppTab } from "../tabs";

/** Ground over the tab bar, so the drawing stands on it and not on the bar. */
const GROUND = 12;
/** After the last card, so the drawing behind the page can be seen. */
const ROOM_FOR_DRAWING = 160;

/**
 * A tab: this phone's background, and over it one scroll of the title (Today, the first tab, leads with
 * the app icon) with a feature's button on its row (`titleAction`), a notice (`notice`, Today: businesses
 * left out, B154), the offline bar (F15) and the content. A long list scrolls itself (`isList`): it puts
 * `useTabHead` first. With no content, the "coming soon" state shows. Me signs out at the end, with a
 * warning while changes wait (B243).
 */
export function TabScreen({
  tab,
  title,
  subtitle,
  over,
  titleAction,
  notice,
  isList = false,
  children,
}: {
  tab: AppTab;
  /** In place of the tab's own name. */
  title?: string;
  subtitle?: string;
  /** The small line above the title of the new look, which has no logo beside it. */
  over?: string;
  titleAction?: ReactNode;
  notice?: ReactNode;
  isList?: boolean;
  children?: ReactNode;
}) {
  const { top } = useSafeAreaInsets();
  const room = useTabBarRoom();
  const background = usePageBackground({ isToday: tab === "today", foot: room + GROUND });
  const endRoom = room + (background?.isDrawn ? ROOM_FOR_DRAWING : tokens.space[6]);
  const name = t(`tabs.${tab}`);
  return (
    <TabPage
      title={title ?? name}
      shortTitle={name}
      subtitle={subtitle}
      over={over}
      start={tab === "today" && !over ? <AppLogo collapsed /> : null}
      end={titleAction}
      topInset={top}
      background={background}
    >
      {({ title: words, onScroll }) => {
        const head = (
          <>
            {words}
            {notice}
            <OfflineBar />
          </>
        );
        if (isList) {
          return <TabHeadContext value={{ head, onScroll, endRoom }}>{children}</TabHeadContext>;
        }
        return (
          <ScrollView
            onScroll={onScroll}
            onScrollBeginDrag={closeSwipedRow}
            scrollEventThrottle={16}
            contentContainerStyle={{
              gap: tokens.space[4],
              paddingHorizontal: tokens.space[4],
              paddingBottom: endRoom,
            }}
          >
            {head}
            {children ?? (tab === "me" ? null : <ComingSoon />)}
            {tab === "me" ? <SignOutButton /> : null}
          </ScrollView>
        );
      }}
    </TabPage>
  );
}

const ComingSoon = () => (
  <GroupCard>
    <EmptyRow icon="clock" title={t("tabs.soon")} body={t("tabs.soonBody")} />
  </GroupCard>
);

function SignOutButton() {
  const isNewLook = useIsNewLook();
  const { warning, busy, signOut, stay, drop } = useSignOut();
  return (
    <>
      <Button variant={isNewLook ? "tertiary" : "secondary"} loading={busy} onPress={signOut}>
        {t(isNewLook ? "me.look.logOut" : "me.signOut")}
      </Button>
      {/* Staying is the main button, dropping is red text (design me-sign-out-unsent-changes). */}
      <Dialog
        visible={warning !== null}
        title={warning?.title ?? ""}
        body={warning?.body ?? ""}
        main={{ label: warning?.stay ?? "", disabled: busy, onPress: stay }}
        second={{
          label: warning?.drop ?? "",
          disabled: busy,
          // The sheet of the new look stays until it is done.
          loading: isNewLook && busy,
          danger: true,
          onPress: drop,
        }}
        onClose={stay}
      />
    </>
  );
}

// The app's tab bar: Expo Router's tabs drawn by @jovi/ui (B351).
import { TabBar, type TabBarProps } from "@jovi/ui";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { t } from "../../../i18n";
import { pressTab } from "../press-tab";
import { APP_TABS } from "../tabs";

export function AppTabBar({
  action,
  needsYou,
  ...bar
}: BottomTabBarProps & {
  action: TabBarProps["action"];
  /** Jobs that need the person, on the Jobs tab; 0: no number (B823). */
  needsYou: number;
}) {
  const count = { value: needsYou, words: t("tabs.jobsNeedYou", { count: needsYou }) };
  return (
    <TabBar
      items={APP_TABS.map(({ id, icon }) => ({
        id,
        icon,
        label: t(`tabs.${id}`),
        ...(id === "jobs" && needsYou > 0 && { count }),
      }))}
      active={bar.state.routes[bar.state.index]?.name ?? ""}
      onSelect={(id) => pressTab(bar, id)}
      action={action}
      bottomInset={bar.insets.bottom}
    />
  );
}

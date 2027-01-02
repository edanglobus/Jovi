// The app's tab bar: Expo Router's tabs drawn by @jovi/ui (B351). The new look's bar ends with More (B997).
import { TabBar, type TabBarItem, type TabBarProps } from "@jovi/ui";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { t } from "../../../i18n";
import { pressTab } from "../press-tab";
import { APP_TABS, type BarAccess, barTabs, MORE } from "../tabs";

export type MoreTab = BarAccess & {
  /** Something in Money waits for the person, said as a dot. */
  isMoneyWaiting: boolean;
  onOpen: () => void;
};

export function AppTabBar({
  action,
  needsYou,
  more = null,
  ...bar
}: BottomTabBarProps & {
  action: TabBarProps["action"];
  /** Jobs that need the person, on the Jobs tab; 0: no number (B823). */
  needsYou: number;
  /** Null: the look before, with Money and Me on the bar. */
  more?: MoreTab | null;
}) {
  const count = { value: needsYou, words: t("tabs.jobsNeedYou", { count: needsYou }) };
  const items: TabBarItem[] = (
    more ? barTabs(more) : APP_TABS.map((tab) => ({ ...tab, label: `tabs.${tab.id}` as const }))
  ).map(({ id, icon, label }) => ({
    id,
    icon,
    label: t(label),
    ...(id === "jobs" && needsYou > 0 && { count }),
    ...(id === MORE && more?.isMoneyWaiting && { sign: t("tabs.moreMoney") }),
  }));
  const open = bar.state.routes[bar.state.index]?.name ?? "";
  const isOnBar = items.some(({ id }) => id === open);
  return (
    <TabBar
      items={items}
      active={more && !isOnBar ? MORE : open}
      onSelect={(id) => (more && id === MORE ? more.onOpen() : pressTab(bar, id))}
      action={action}
      bottomInset={bar.insets.bottom}
    />
  );
}

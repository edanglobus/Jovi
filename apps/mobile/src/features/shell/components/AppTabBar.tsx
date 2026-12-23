// The app's tab bar: Expo Router's tabs drawn by @jovi/ui (B351).
import { TabBar, type TabBarProps } from "@jovi/ui";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { t } from "../../../i18n";
import { pressTab } from "../press-tab";
import { APP_TABS } from "../tabs";

export function AppTabBar({
  action,
  ...bar
}: BottomTabBarProps & { action: TabBarProps["action"] }) {
  return (
    <TabBar
      items={APP_TABS.map(({ id, icon }) => ({ id, icon, label: t(`tabs.${id}`) }))}
      active={bar.state.routes[bar.state.index]?.name ?? ""}
      onSelect={(id) => pressTab(bar, id)}
      action={action}
      bottomInset={bar.insets.bottom}
    />
  );
}

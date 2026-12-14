import { colors, textStyles } from "@jovi/ui";
import { Tabs } from "expo-router";
import { APP_TABS } from "../../features/shell";
import { t } from "../../i18n";

// The same four tabs for owner and tech (standards/mobile/features.md).
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.inkFaint,
        tabBarLabelStyle: textStyles.caption,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.separator },
      }}
    >
      {APP_TABS.map((tab) => (
        <Tabs.Screen key={tab} name={tab} options={{ title: t(`tabs.${tab}`) }} />
      ))}
    </Tabs>
  );
}

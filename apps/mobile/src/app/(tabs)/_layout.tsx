import { colors, textStyles } from "@jovi/ui";
import { Tabs } from "expo-router";
import { usePushSignUp } from "../../features/notifications";
import { APP_TABS } from "../../features/shell";
import { useOutboxRounds } from "../../features/tech-job";
import { t } from "../../i18n";

// The same four tabs for owner and tech (standards/mobile/features.md).
export default function TabsLayout() {
  // Moves and closes saved offline are sent while the tabs are open (B28, B94).
  useOutboxRounds();
  // This phone's push token is saved while signed in and removed before sign out (B359).
  usePushSignUp();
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

import { Tabs } from "expo-router/js-tabs";
import { JobSentToast, useNewJobAction } from "../../features/new-job";
import { usePushSignUp } from "../../features/notifications";
import { AboveTabBar, APP_TABS, AppTabBar } from "../../features/shell";
import { HandBackToast, useOutboxRounds } from "../../features/tech-job";
import { t } from "../../i18n";

// The same four tabs for owner and tech (standards/mobile/features.md).
export default function TabsLayout() {
  // Moves and closes saved offline are sent while the tabs are open (B28, B94).
  useOutboxRounds();
  // This phone's push token is saved while signed in and removed before sign out (B359).
  usePushSignUp();
  const newJob = useNewJobAction();
  return (
    <>
      <Tabs
        screenOptions={{ headerShown: false }}
        tabBar={(bar) => <AppTabBar {...bar} action={newJob} />}
      >
        {APP_TABS.map(({ id }) => (
          <Tabs.Screen key={id} name={id} options={{ title: t(`tabs.${id}`) }} />
        ))}
      </Tabs>
      <AboveTabBar>
        <JobSentToast />
        <HandBackToast />
      </AboveTabBar>
    </>
  );
}

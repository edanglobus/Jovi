import { useColors } from "@jovi/ui";
import { Tabs } from "expo-router/js-tabs";
import type { ComponentProps } from "react";
import { boardKey } from "../../features/board";
import { calendarKey } from "../../features/calendar";
import { scheduleKey } from "../../features/my-schedule";
import { JobSentToast, useNewJobAction } from "../../features/new-job";
import { usePushSignUp } from "../../features/notifications";
import { jobsSearchKey, useNeedsYouCount } from "../../features/search";
import { AboveTabBar, APP_TABS, AppTabBar } from "../../features/shell";
import { AllSentToast, HandBackToast, useOutboxRounds } from "../../features/tech-job";
import { AssignedToast } from "../../features/who-takes-it";
import { t } from "../../i18n";

// Where a job just sent shows: read again after Undo.
const SENT_JOB_READS = [boardKey, calendarKey, () => scheduleKey, () => jobsSearchKey];

/** Its own component, so a new number draws the bar again and not the tabs. */
function CountedTabBar(bar: Omit<ComponentProps<typeof AppTabBar>, "needsYou">) {
  return <AppTabBar {...bar} needsYou={useNeedsYouCount()} />;
}

// The same four tabs for owner and tech (standards/mobile/features.md).
export default function TabsLayout() {
  // Moves and closes saved offline are sent while the tabs are open (B28, B94).
  useOutboxRounds();
  // This phone's push token is saved while signed in and removed before sign out (B359).
  usePushSignUp();
  const newJob = useNewJobAction();
  const { bg } = useColors();
  return (
    <>
      <Tabs
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: bg.page } }}
        tabBar={(bar) => <CountedTabBar {...bar} action={newJob} />}
      >
        {APP_TABS.map(({ id }) => (
          <Tabs.Screen key={id} name={id} options={{ title: t(`tabs.${id}`) }} />
        ))}
      </Tabs>
      <AboveTabBar>
        {/* First, so a message with Undo stays on top of it. */}
        <AllSentToast />
        <AssignedToast />
        <JobSentToast shownIn={SENT_JOB_READS} />
        <HandBackToast />
      </AboveTabBar>
    </>
  );
}

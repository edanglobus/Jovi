import { useColors } from "@jovi/ui";
import { Tabs } from "expo-router/js-tabs";
import type { ComponentProps } from "react";
import { InClock } from "../../features/appearance";
import { boardKey } from "../../features/board";
import { calendarKey } from "../../features/calendar";
import { useMoreTab } from "../../features/more";
import { scheduleKey } from "../../features/my-schedule";
import { JobSentToast, useNewJobAction } from "../../features/new-job";
import { usePushSignUp } from "../../features/notifications";
import { jobsSearchKey, useNeedsYouCount } from "../../features/search";
import { AboveTabBar, AppTabBar, TAB_ROUTES } from "../../features/shell";
import { AllSentToast, HandBackToast, useOutboxRounds } from "../../features/tech-job";
import { AssignedToast } from "../../features/who-takes-it";

// Where a job just sent shows: read again after Undo.
const SENT_JOB_READS = [boardKey, calendarKey, () => scheduleKey, () => jobsSearchKey];

/** Its own component, so a new number draws the bar again and not the tabs. */
function CountedTabBar(bar: Omit<ComponentProps<typeof AppTabBar>, "needsYou" | "more">) {
  return <AppTabBar {...bar} needsYou={useNeedsYouCount()} more={useMoreTab()} />;
}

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
        // Calendar goes back to where it was opened from, not to the first tab.
        backBehavior="history"
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: bg.page } }}
        screenLayout={({ children }) => <InClock>{children}</InClock>}
        tabBar={(bar) => <CountedTabBar {...bar} action={newJob} />}
      >
        {TAB_ROUTES.map((name) => (
          <Tabs.Screen key={name} name={name} />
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

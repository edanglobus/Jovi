import { useRouter } from "expo-router";
import { useSignedIn } from "../../features/auth";
import { CalendarButton, calendarRoute } from "../../features/calendar";
import { JobsList } from "../../features/search";
import { TabScreen } from "../../features/shell";
import { JoinTeamCard } from "../../features/team";

export default function JobsTab() {
  const router = useRouter();
  const signedIn = useSignedIn();
  const isInNone = signedIn !== null && Object.keys(signedIn.businesses).length === 0;
  return (
    <TabScreen
      tab="jobs"
      isList={!isInNone}
      titleAction={<CalendarButton onOpen={() => router.push(calendarRoute)} />}
    >
      {isInNone ? <JoinTeamCard /> : <JobsList />}
    </TabScreen>
  );
}

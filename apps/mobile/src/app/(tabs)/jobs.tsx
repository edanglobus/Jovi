import { useRouter } from "expo-router";
import { CalendarButton, calendarRoute } from "../../features/calendar";
import { CustomersLink, customersRoute } from "../../features/customers";
import { JobsList } from "../../features/search";
import { TabScreen } from "../../features/shell";

export default function JobsTab() {
  const router = useRouter();
  return (
    <TabScreen
      tab="jobs"
      titleAction={<CalendarButton onOpen={() => router.push(calendarRoute)} />}
      action={<CustomersLink onOpen={() => router.push(customersRoute)} />}
    >
      <JobsList />
    </TabScreen>
  );
}

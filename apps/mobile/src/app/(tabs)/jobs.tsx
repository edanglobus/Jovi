import { useRouter } from "expo-router";
import { CustomersLink, customersRoute } from "../../features/customers";
import { JobsList } from "../../features/search";
import { TabScreen } from "../../features/shell";

export default function JobsTab() {
  const router = useRouter();
  return (
    <TabScreen tab="jobs" action={<CustomersLink onOpen={() => router.push(customersRoute)} />}>
      <JobsList />
    </TabScreen>
  );
}

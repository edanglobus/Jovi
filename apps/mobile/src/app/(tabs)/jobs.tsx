import { useRouter } from "expo-router";
import { CustomersLink, customersRoute } from "../../features/customers";
import { TabScreen } from "../../features/shell";

export default function JobsTab() {
  const router = useRouter();
  return (
    <TabScreen tab="jobs" action={<CustomersLink onOpen={() => router.push(customersRoute)} />} />
  );
}

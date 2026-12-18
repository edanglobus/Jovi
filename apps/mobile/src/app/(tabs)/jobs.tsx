import { useRouter } from "expo-router";
import { useState } from "react";
import { CustomersLink, customersRoute } from "../../features/customers";
import { JobsList, SavedSetsButton } from "../../features/search";
import { TabScreen } from "../../features/shell";

export default function JobsTab() {
  const router = useRouter();
  const [setsOpen, setSetsOpen] = useState(false);
  return (
    <TabScreen
      tab="jobs"
      titleAction={<SavedSetsButton onPress={() => setSetsOpen(true)} />}
      action={<CustomersLink onOpen={() => router.push(customersRoute)} />}
    >
      <JobsList setsOpen={setsOpen} onSetsClose={() => setSetsOpen(false)} />
    </TabScreen>
  );
}

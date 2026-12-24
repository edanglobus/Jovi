import { JobsList } from "../../features/search";
import { TabScreen } from "../../features/shell";

export default function JobsTab() {
  return (
    <TabScreen tab="jobs">
      <JobsList />
    </TabScreen>
  );
}

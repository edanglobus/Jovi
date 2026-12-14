import { NewJobButton } from "../../features/new-job";
import { TabScreen } from "../../features/shell";

export default function TodayTab() {
  return <TabScreen tab="today" action={<NewJobButton />} />;
}

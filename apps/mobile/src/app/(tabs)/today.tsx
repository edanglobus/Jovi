import { NewJobButton } from "../../features/new-job";
import { TabScreen } from "../../features/shell";
import { TechOffers } from "../../features/tech-job";

export default function TodayTab() {
  return (
    <TabScreen
      tab="today"
      action={
        <>
          <NewJobButton />
          <TechOffers />
        </>
      }
    />
  );
}

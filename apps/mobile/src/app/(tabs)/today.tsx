import { useSignedIn } from "../../features/auth";
import { NewJobButton } from "../../features/new-job";
import { TabScreen } from "../../features/shell";
import { acceptsJobs, TechOffers } from "../../features/tech-job";

export default function TodayTab() {
  const signedIn = useSignedIn();
  // A tech's Today shows their offers; others keep the "coming soon" state until B20.
  return (
    <TabScreen tab="today" action={<NewJobButton />}>
      {signedIn && acceptsJobs(signedIn.businesses) ? <TechOffers /> : undefined}
    </TabScreen>
  );
}

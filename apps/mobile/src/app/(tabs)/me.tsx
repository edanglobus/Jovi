import { NewGroups } from "@jovi/ui";
import { useIsNewLook } from "../../features/appearance";
import { BusinessRows } from "../../features/business-settings";
import { CustomersLink } from "../../features/customers";
import { MeLinks, NewMe } from "../../features/me";
import { TabScreen } from "../../features/shell";
import { TakingSwitches, useTakingSwitches } from "../../features/tech-job";

export default function MeTab() {
  if (useIsNewLook()) return <NewMeTab />;
  return (
    <TabScreen tab="me">
      <BusinessRows />
      <CustomersLink />
      <MeLinks />
    </TabScreen>
  );
}

function NewMeTab() {
  return (
    <NewGroups>
      <TabScreen tab="me">
        <NewMe>
          <TakingSwitches rows={useTakingSwitches(false)} />
          <BusinessRows />
        </NewMe>
      </TabScreen>
    </NewGroups>
  );
}

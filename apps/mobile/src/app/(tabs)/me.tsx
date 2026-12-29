import { NewGroups } from "@jovi/ui";
import { useIsNewLook } from "../../features/appearance";
import { useSignedIn } from "../../features/auth";
import { BusinessRows } from "../../features/business-settings";
import { CustomersLink, showCustomersButton } from "../../features/customers";
import { MeLinks, NewMe } from "../../features/me";
import { hasScheduleRow } from "../../features/my-schedule";
import { TabScreen } from "../../features/shell";
import { useTeamRow } from "../../features/team";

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
  const businesses = useSignedIn()?.businesses ?? {};
  return (
    <NewGroups>
      <TabScreen tab="me">
        <NewMe
          businesses={<BusinessRows />}
          hasSchedule={hasScheduleRow(businesses)}
          hasCustomers={showCustomersButton(businesses)}
          team={useTeamRow()}
        />
      </TabScreen>
    </NewGroups>
  );
}

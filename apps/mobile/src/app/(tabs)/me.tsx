import { BusinessRows } from "../../features/business-settings";
import { CustomersLink } from "../../features/customers";
import { MeLinks } from "../../features/me";
import { TabScreen } from "../../features/shell";

export default function MeTab() {
  return (
    <TabScreen tab="me" scroll>
      <BusinessRows />
      <MeLinks />
      <CustomersLink />
    </TabScreen>
  );
}

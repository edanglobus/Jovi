import { BusinessRows } from "../../features/business-settings";
import { CustomersLink } from "../../features/customers";
import { MeLinks } from "../../features/me";
import { TabScreen } from "../../features/shell";
import { LocationRows } from "../../features/tech-job";

export default function MeTab() {
  return (
    <TabScreen tab="me" scroll>
      <BusinessRows />
      <LocationRows />
      <MeLinks />
      <CustomersLink />
    </TabScreen>
  );
}

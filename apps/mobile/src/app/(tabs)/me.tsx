import { BusinessRows } from "../../features/business-settings";
import { CustomersLink } from "../../features/customers";
import { MeLinks } from "../../features/me";
import { NotificationsLinks } from "../../features/notifications";
import { TabScreen } from "../../features/shell";

export default function MeTab() {
  return (
    <TabScreen tab="me" scroll>
      <BusinessRows />
      <NotificationsLinks />
      <MeLinks />
      <CustomersLink />
    </TabScreen>
  );
}

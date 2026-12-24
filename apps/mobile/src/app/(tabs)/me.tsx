import { JobTypesLink, SettleUpDayLink } from "../../features/business-settings";
import { CustomersLink } from "../../features/customers";
import { MeLinks } from "../../features/me";
import { NotificationsLinks } from "../../features/notifications";
import { TabScreen } from "../../features/shell";
import { TeamLink } from "../../features/team";

export default function MeTab() {
  return (
    <TabScreen tab="me" scroll>
      <NotificationsLinks />
      <MeLinks />
      <CustomersLink />
      <JobTypesLink />
      <SettleUpDayLink />
      <TeamLink />
    </TabScreen>
  );
}

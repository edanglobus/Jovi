import { JobTypesLink, SettleUpDayLink } from "../../features/business-settings";
import { MeLinks } from "../../features/me";
import { NotificationsLinks } from "../../features/notifications";
import { TabScreen } from "../../features/shell";
import { InviteTechLink } from "../../features/team";

export default function MeTab() {
  return (
    <TabScreen tab="me" scroll>
      <NotificationsLinks />
      <MeLinks />
      <JobTypesLink />
      <SettleUpDayLink />
      <InviteTechLink />
    </TabScreen>
  );
}

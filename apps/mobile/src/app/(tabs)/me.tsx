import { MeLinks } from "../../features/me";
import { NotificationsLinks } from "../../features/notifications";
import { TabScreen } from "../../features/shell";

export default function MeTab() {
  return (
    <TabScreen tab="me">
      <NotificationsLinks />
      <MeLinks />
    </TabScreen>
  );
}

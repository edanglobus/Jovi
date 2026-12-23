import { useLocalSearchParams } from "expo-router";
import { InviteScreen } from "../../../features/team";

export default function InviteRoute() {
  const { businessId, inviteId } = useLocalSearchParams<{
    businessId: string;
    inviteId?: string;
  }>();
  return <InviteScreen businessId={businessId} inviteId={inviteId ?? null} />;
}

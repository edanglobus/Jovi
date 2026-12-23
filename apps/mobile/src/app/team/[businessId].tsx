import { useLocalSearchParams } from "expo-router";
import { TeamScreen } from "../../features/team";

export default function TeamRoute() {
  const { businessId } = useLocalSearchParams<{ businessId: string }>();
  return <TeamScreen key={businessId} businessId={businessId} />;
}

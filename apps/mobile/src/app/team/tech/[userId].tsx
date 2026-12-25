import { useLocalSearchParams } from "expo-router";
import { TechScreen } from "../../../features/team";

export default function TechRoute() {
  const { userId, businessId } = useLocalSearchParams<{ userId: string; businessId: string }>();
  return <TechScreen key={`${businessId} ${userId}`} businessId={businessId} userId={userId} />;
}

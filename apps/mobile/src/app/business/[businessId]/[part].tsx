import { useLocalSearchParams } from "expo-router";
import { BusinessEditScreen } from "../../../features/business-settings";

export default function BusinessPartRoute() {
  const { businessId, part } = useLocalSearchParams<{ businessId: string; part: string }>();
  return <BusinessEditScreen key={`${businessId}.${part}`} businessId={businessId} part={part} />;
}

import { useLocalSearchParams } from "expo-router";
import { BusinessScreen } from "../../../features/business-settings";

export default function BusinessRoute() {
  const { businessId } = useLocalSearchParams<{ businessId: string }>();
  return <BusinessScreen key={businessId} businessId={businessId} />;
}

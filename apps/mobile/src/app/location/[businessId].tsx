import { useLocalSearchParams } from "expo-router";
import { LocationScreen } from "../../features/tech-job";

export default function LocationRoute() {
  const { businessId } = useLocalSearchParams<{ businessId: string }>();
  return <LocationScreen key={businessId} businessId={businessId} />;
}

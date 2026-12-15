import { useLocalSearchParams } from "expo-router";
import { NewJobScreen } from "../features/new-job";

export default function NewJobRoute() {
  // Set when opened from a calendar slot (B137).
  const slot = useLocalSearchParams<{
    businessId?: string;
    scheduledAt?: string;
    techId?: string;
    techName?: string;
  }>();
  return <NewJobScreen slot={slot} />;
}

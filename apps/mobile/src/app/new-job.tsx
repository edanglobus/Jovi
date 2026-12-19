import { useLocalSearchParams } from "expo-router";
import { NewJobScreen } from "../features/new-job";

export default function NewJobRoute() {
  // Set when opened from a calendar slot (B137) or a customer card (B84).
  const { phone, name, address, ...slot } = useLocalSearchParams<{
    businessId?: string;
    scheduledAt?: string;
    techId?: string;
    techName?: string;
    phone?: string;
    name?: string;
    address?: string;
  }>();
  const customer = { businessId: slot.businessId, phone, name, address };
  return <NewJobScreen slot={slot} customer={customer} />;
}

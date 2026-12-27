import { useLocalSearchParams } from "expo-router";
import { NewJobScreen } from "../features/new-job";

export default function NewJobRoute() {
  // Set when opened from a calendar slot (B137), a customer card (B84) or Not finished on Today (B858).
  const { phone, name, address, draftId, ...slot } = useLocalSearchParams<{
    businessId?: string;
    scheduledAt?: string;
    techId?: string;
    techName?: string;
    phone?: string;
    name?: string;
    address?: string;
    draftId?: string;
  }>();
  const customer = { businessId: slot.businessId, phone, name, address };
  return <NewJobScreen slot={slot} customer={customer} resume={draftId} />;
}

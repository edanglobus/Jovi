import { useLocalSearchParams } from "expo-router";
import { CustomerScreen } from "../../features/customers";

export default function CustomerRoute() {
  const { customerId, businessId } = useLocalSearchParams<{
    customerId: string;
    businessId: string;
  }>();
  return (
    <CustomerScreen
      key={`${businessId}.${customerId}`}
      businessId={businessId}
      customerId={customerId}
    />
  );
}

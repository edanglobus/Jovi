import { useLocalSearchParams } from "expo-router";
import { EditCustomerScreen } from "../../../features/customers";

export default function EditCustomerRoute() {
  const { customerId, businessId } = useLocalSearchParams<{
    customerId: string;
    businessId: string;
  }>();
  return (
    <EditCustomerScreen
      key={`${businessId}.${customerId}`}
      businessId={businessId}
      customerId={customerId}
    />
  );
}

import { useRouter } from "expo-router";
import { CustomersScreen, customerRoute } from "../../features/customers";

export default function CustomersRoute() {
  const router = useRouter();
  return (
    <CustomersScreen
      onOpenCustomer={(businessId, customerId) =>
        router.push(customerRoute(businessId, customerId))
      }
    />
  );
}

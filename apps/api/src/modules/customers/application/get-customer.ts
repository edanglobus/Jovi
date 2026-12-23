// One customer for the customer card (F8, B25). The database checks customer.view, live.
import type { CustomerCard } from "@jovi/shared";
import type { CustomersRepo } from "./ports";

export const getCustomer =
  ({ customers }: { customers: CustomersRepo }) =>
  (userId: string, businessId: string, customerId: string): Promise<CustomerCard | null> =>
    customers.byId(userId, businessId, customerId);

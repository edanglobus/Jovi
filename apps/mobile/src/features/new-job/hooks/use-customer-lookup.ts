import { useQuery } from "@tanstack/react-query";
import { api } from "../../auth";
import { customerLookupOptions } from "../customer-lookup";

/** The customer with this phone; off without `customer.view`. */
export const useCustomerLookup = (
  businessId: string,
  phone: string | null,
  canSeeCustomers: boolean,
) => useQuery(customerLookupOptions({ api, businessId, phone, canSeeCustomers }));

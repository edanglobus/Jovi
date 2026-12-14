// What the customers use cases need from the outside. Adapters implement these.
import type { CustomerLookup, PhoneE164 } from "@jovi/shared";

export interface CustomersRepo {
  /** The business's customer with this E.164 phone, or null. Runs as the caller. */
  findByPhone(userId: string, businessId: string, phone: PhoneE164): Promise<CustomerLookup | null>;
}

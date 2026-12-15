// What the customers use cases need from the outside. Adapters implement these.
import type { CustomerLookup, ErasedCustomer, PhoneE164 } from "@jovi/shared";

export type EraseAnswer =
  | { outcome: "erased"; customer: ErasedCustomer }
  | { outcome: "has_open_job" | "not_found" };

export interface CustomersRepo {
  /** The business's customer with this E.164 phone, or null. Runs as the caller. */
  findByPhone(userId: string, businessId: string, phone: PhoneE164): Promise<CustomerLookup | null>;
  /**
   * Erases phone, name and last address, and the jobs' address, notes and custom fields, saved
   * answers too (customers.erase). Runs as the caller.
   */
  erase(userId: string, businessId: string, customerId: string): Promise<EraseAnswer>;
}

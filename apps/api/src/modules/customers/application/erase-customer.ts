// Erase a customer's personal data on request (CCPA, product spec 8.6). The database decides:
// it checks customer.erase, refuses while a job is open, and keeps jobs and ledger lines.
import { type ErasedCustomer, err, ok, type Result } from "@jovi/shared";
import type { CustomersRepo } from "./ports";

export type EraseCustomerError = "customer_has_open_job" | "not_found";

export const eraseCustomer =
  ({ customers }: { customers: CustomersRepo }) =>
  async (
    userId: string,
    businessId: string,
    customerId: string,
  ): Promise<Result<{ customer: ErasedCustomer }, EraseCustomerError>> => {
    const erased = await customers.erase(userId, businessId, customerId);
    switch (erased.outcome) {
      case "erased":
        return ok({ customer: erased.customer });
      case "has_open_job":
        return err("customer_has_open_job");
      case "not_found":
        return err("not_found");
    }
  };

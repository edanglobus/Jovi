// Edit a customer (B503). The database decides: it checks customer.edit and customer.view, live, and
// refuses a phone another customer of the business has.
// Spec: agent-os/specs/2026-12-23-0651-calendar-customers
import { type CustomerCard, type EditCustomer, err, ok, type Result } from "@jovi/shared";
import type { CustomersRepo } from "./ports";

export type EditCustomerError = "phone_taken" | "not_found";

export const editCustomer =
  ({ customers }: { customers: CustomersRepo }) =>
  async (
    userId: string,
    customerId: string,
    { businessId, ...changes }: EditCustomer,
  ): Promise<Result<{ customer: CustomerCard }, EditCustomerError>> => {
    const edited = await customers.edit(userId, businessId, customerId, changes);
    return edited.outcome === "edited" ? ok({ customer: edited.customer }) : err(edited.outcome);
  };

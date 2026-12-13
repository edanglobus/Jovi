// Find a customer by phone (F1): fills name and last address on a new job.
import type { Customer, PhoneE164 } from "@jovi/shared";
import type { CustomersRepo } from "./ports";

export const lookupCustomer =
  ({ customers }: { customers: CustomersRepo }) =>
  async (
    userId: string,
    businessId: string,
    phone: PhoneE164,
  ): Promise<{ customer: Customer | null }> => ({
    customer: await customers.findByPhone(userId, businessId, phone),
  });

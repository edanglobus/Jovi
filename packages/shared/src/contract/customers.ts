// Customers routes. Spec: agent-os/specs/2026-12-13-2115-customers-lookup
import { z } from "zod";
import { phoneSchema } from "../phone";
import { defineRoute } from "./route";

export const customerSchema = z.object({
  id: z.uuid(),
  businessId: z.uuid(),
  phone: z.string().describe("E.164"),
  name: z.string().nullable(),
  pastJobCount: z.int().min(0),
  lastAddress: z.string().nullable(),
});

export type Customer = z.infer<typeof customerSchema>;

/** The customer as lookup answers it: plus the amount of their last done job (F1 chip). */
export const customerLookupSchema = customerSchema.extend({
  lastJobAmountCents: z
    .int()
    .min(0)
    .nullable()
    .describe("Cents of the last done job in this business; null when none"),
});

export type CustomerLookup = z.infer<typeof customerLookupSchema>;

/** The customer as the job's own tech sees them: only who to call (8.6). */
export const jobContactSchema = z.object({
  name: z.string().nullable(),
  phone: z.string().describe("E.164"),
});

export type JobContact = z.infer<typeof jobContactSchema>;

// POST, not GET: the phone is personal data and must stay out of URLs and access logs.
export const lookupCustomer = defineRoute({
  id: "lookupCustomer",
  method: "post",
  path: "/v1/customers/lookup",
  tag: "customers",
  summary:
    "Find a business's customer by phone, to fill name and last address on a new job. No customer answers customer null",
  access: "customer.view",
  body: z.object({
    businessId: z.uuid(),
    phone: phoneSchema.describe("Typed any way; matched as E.164"),
  }),
  response: { status: 200, schema: z.object({ customer: customerLookupSchema.nullable() }) },
  errors: [{ status: 404, code: "not_found", when: "The caller is not in the business" }],
});

/** What an erase answers: the personal values are gone, so only ids and when. */
export const erasedCustomerSchema = z.object({
  id: z.uuid(),
  businessId: z.uuid(),
  erasedAt: z.iso.datetime(),
});

export type ErasedCustomer = z.infer<typeof erasedCustomerSchema>;

// Spec: agent-os/specs/2026-12-15-0059-customer-erase. POST, not DELETE: an erase is final, a
// DELETE is a soft delete with a restore window.
export const eraseCustomer = defineRoute({
  id: "eraseCustomer",
  method: "post",
  path: "/v1/customers/{customerId}/erase",
  tag: "customers",
  summary:
    "Erase a customer's phone, name and last address on request (CCPA). Jobs, amounts and ledger lines stay. Sending it again answers the first erase",
  access: "customer.erase",
  params: z.object({ customerId: z.uuid() }),
  body: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: z.object({ customer: erasedCustomerSchema }) },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or no such customer",
    },
    {
      status: 409,
      code: "customer_has_open_job",
      when: "The customer has a job that is not done or canceled; close or cancel it first",
    },
  ],
});

// eraseCustomer joins this list with its red tests (the drift test refuses an unserved route).
export const customerRoutes = [lookupCustomer] as const;

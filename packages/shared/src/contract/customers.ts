// Customers routes. Spec: agent-os/specs/2026-12-13-2115-customers-lookup
import { z } from "zod";
import { phoneSchema } from "../phone";
import {
  customerFiltersSchema,
  customerOrders,
  listCustomerFilterChoices,
  listSavedCustomerFilters,
  saveCustomerFilters,
} from "./customer-filters";
import { defineRoute, pageOf, pageQuerySchema } from "./route";
import { cleanLine, searchInput } from "./text-inputs";

/**
 * A customer's email as typed (B124): trimmed and saved lower case, so one address is one key.
 * ASCII only, like the database check (lower() there and toLowerCase() here agree only on ASCII),
 * so an address the contract takes is never refused by the database.
 */
export const customerEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(
    z
      .email()
      .max(254)
      .regex(/^[\x21-\x7e]+$/, "Use only ASCII letters, digits and symbols"),
  )
  .describe("The customer's email; saved lower case");

/** The longest name and address an edit takes; the phone's fields stop there too. */
export const CUSTOMER_NAME_MAX = 80;
export const CUSTOMER_ADDRESS_MAX = 300;
/** How many properties one client can have (B620); the database refuses more too. */
export const CUSTOMER_PROPERTIES_MAX = 100;

// Spec: agent-os/specs/2026-12-25-2300-clients-companies-properties (B620)
/** A place of the client, e.g. one building of a property management company. */
export const customerPropertySchema = z.object({
  label: cleanLine(z.string().trim().max(CUSTOMER_NAME_MAX))
    .nullable()
    .describe("What the business calls it, like Building A; null when none"),
  address: cleanLine(z.string().trim().min(1).max(CUSTOMER_ADDRESS_MAX)),
});

export type CustomerProperty = z.infer<typeof customerPropertySchema>;

export const customerSchema = z.object({
  id: z.uuid(),
  businessId: z.uuid(),
  phone: z.string().describe("E.164"),
  name: z.string().nullable(),
  pastJobCount: z.int().min(0),
  lastAddress: z.string().nullable(),
  email: z.string().nullable().describe("null when the customer gave none"),
  company: z.string().nullable().describe("The company they are or work for"),
  properties: z
    .array(customerPropertySchema)
    .describe("Their places, in the order they were saved"),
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

// Spec: agent-os/specs/2026-12-19-0425-customer-email-field (B133, #310)
/** The customer on the tech's work view: plus the saved email, only on a job the tech created. */
export const workContactSchema = jobContactSchema.extend({
  email: z
    .string()
    .nullable()
    .describe(
      "Only on a job the caller created; else null (write-only, #310). On a job a tech added, the email they typed, never the saved one (B435)",
    ),
});

export type WorkContact = z.infer<typeof workContactSchema>;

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
    "Erase a customer's phone, name and last address on request (CCPA), and their jobs' address, notes and custom fields, saved answers included. Jobs, amounts and ledger lines stay. Sending it again answers the first erase",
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

// Spec: agent-os/specs/2026-12-15-0157-customer-history. Customer history (F8, B25).
/** One row of the customers list: who, how many jobs, and what they paid in that business. */
export const customerListItemSchema = z.object({
  id: z.uuid(),
  businessId: z.uuid(),
  name: z.string().nullable(),
  company: z.string().nullable(),
  phone: z.string().describe("E.164"),
  pastJobCount: z.int().min(0),
  spentCents: z
    .int()
    .min(0)
    .describe("What the customer paid for done jobs in this business, tax too"),
  // Spec: agent-os/specs/2027-01-02-0010-customer-filters (B1002). Optional: an older API leaves it out.
  owesCents: z
    .int()
    .min(0)
    .nullable()
    .optional()
    .describe(
      "What they still owe for jobs closed and not paid, tax too; 0 when none has a price yet, null when nothing is owed or the person does not see every job",
    ),
  // Spec: agent-os/specs/2026-12-15-0555-web-customers (B105). Additive, both nullable.
  lastAddress: z.string().nullable().describe("The customer's saved last address"),
  lastJob: z
    .object({ start: z.iso.datetime(), jobType: z.string() })
    .nullable()
    .describe(
      "The customer's newest live job in this business by start, canceled ones left out; null when none",
    ),
});

export type CustomerListItem = z.infer<typeof customerListItemSchema>;

// POST, not GET: the search text can be a phone or a name, which must stay out of URLs and logs.
export const searchCustomers = defineRoute({
  id: "searchCustomers",
  method: "post",
  path: "/v1/customers/search",
  tag: "customers",
  summary:
    "The customers list, filtered and ordered as asked, across your businesses where you see customers, or one. Search by part of the name, the company, an address, or 4 or more phone digits",
  access: "signed_in",
  noBusinessCheck:
    "Reads across the caller's businesses; a businessId filter is checked, and the database keeps only businesses where the caller has customer.view, live",
  body: pageQuerySchema.extend({
    businessId: z.uuid().optional().describe("Leave out for every business you are in (ADR 0010)"),
    q: searchInput
      .optional()
      .describe("Part of the name, the company, an address, or phone digits"),
    // Spec: agent-os/specs/2026-12-24-0910-customers-last-served (B580)
    order: z
      .enum(customerOrders)
      .optional()
      .describe(
        "last_job: by the start of lastJob, latest first; a customer without one stands at when they were saved. jobs, paid and owes: the most first. Left out: the last saved first. Keep order and filters the same for every page of a list",
      ),
    // Spec: agent-os/specs/2027-01-02-0010-customer-filters (B1002)
    filters: customerFiltersSchema.optional(),
  }),
  response: {
    status: 200,
    schema: pageOf(customerListItemSchema).extend({
      total: z.int().min(0).describe("Customers matching the search, every page"),
    }),
  },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "q is under 2 or over 100 characters, a filter is wrong (from above to too), or the cursor is broken or of another order",
    },
    {
      status: 403,
      code: "permission_denied",
      when: "The caller has no customer.view in businessId, or access was turned off after the token was issued",
    },
    { status: 404, code: "not_found", when: "The caller is not in the businessId business" },
  ],
});

export type CustomerSearch = z.infer<typeof searchCustomers.body>;
export type CustomerSearchPage = z.infer<typeof searchCustomers.response.schema>;

// Spec: agent-os/specs/2026-12-23-0651-calendar-customers (B502)
/** The customer as the card answers it: plus the money and last job of the customers list. */
export const customerCardSchema = customerSchema.extend({
  ...customerListItemSchema.pick({ spentCents: true, lastJob: true }).shape,
  createdAt: z.iso.datetime().describe("UTC. When the customer was first saved"),
  // Spec: agent-os/specs/2026-12-25-2000-customer-email-added-by (B596)
  emailAddedBy: z
    .object({ name: z.string().nullable().describe("null when they were erased") })
    .nullable()
    .optional()
    .describe(
      "Who typed the email, when they can't create jobs here (a tech); null when the office did or there is no email. Missing from an older API",
    ),
});

export type CustomerCard = z.infer<typeof customerCardSchema>;

export const getCustomer = defineRoute({
  id: "getCustomer",
  method: "get",
  path: "/v1/customers/{customerId}",
  tag: "customers",
  summary:
    "One customer for the customer card: name, phone, last address, past job count, what they paid, last job and since when. Their jobs come from searchJobs with customerId",
  access: "customer.view",
  params: z.object({ customerId: z.uuid() }),
  query: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: z.object({ customer: customerCardSchema }) },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or no such customer (or it was erased)",
    },
  ],
});

/** What an edit may change. A field left out stays as it is. */
const customerEditFields = z.object({
  name: cleanLine(z.string().trim().max(CUSTOMER_NAME_MAX))
    .nullable()
    .optional()
    .describe("null or blank clears it"),
  phone: phoneSchema.optional().describe("Typed any way; saved as E.164. It can't be cleared"),
  email: customerEmailSchema.nullable().optional().describe("Saved lower case; null clears it"),
  lastAddress: cleanLine(z.string().trim().max(CUSTOMER_ADDRESS_MAX))
    .nullable()
    .optional()
    .describe("null or blank clears it. Saved jobs keep their own address"),
  company: cleanLine(z.string().trim().max(CUSTOMER_NAME_MAX))
    .nullable()
    .optional()
    .describe("null or blank clears it"),
  properties: z
    .array(customerPropertySchema)
    .max(CUSTOMER_PROPERTIES_MAX)
    .optional()
    .describe("The whole list: one left out is removed"),
});

export const editCustomer = defineRoute({
  id: "editCustomer",
  method: "patch",
  path: "/v1/customers/{customerId}",
  tag: "customers",
  summary:
    "Change a customer's name, company, phone, email, address or properties; only the fields sent change. Saved jobs and sent invoices keep what they have. Needs customer.view too (the answer is the whole customer)",
  access: "customer.edit",
  params: z.object({ customerId: z.uuid() }),
  body: z
    .object({ businessId: z.uuid(), ...customerEditFields.shape })
    .refine((body) => Object.keys(customerEditFields.shape).some((key) => key in body), {
      message: "Send at least one field to change",
    }),
  response: { status: 200, schema: z.object({ customer: customerCardSchema }) },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or no such customer (or it was erased)",
    },
    {
      status: 409,
      code: "customer_phone_taken",
      when: "Another customer of the business has this phone. Nothing is saved, and it does not say who",
    },
  ],
});

export type EditCustomer = z.infer<typeof editCustomer.body>;

export const customerRoutes = [
  lookupCustomer,
  eraseCustomer,
  searchCustomers,
  getCustomer,
  editCustomer,
  listCustomerFilterChoices,
  listSavedCustomerFilters,
  saveCustomerFilters,
] as const;

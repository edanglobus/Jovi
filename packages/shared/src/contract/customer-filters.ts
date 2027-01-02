// What narrows and orders the customers list, and the mixes a person keeps (B1002).
// Spec: agent-os/specs/2027-01-02-0010-customer-filters
import { z } from "zod";
import { defineRoute } from "./route";
import { MAX_SAVED_FILTERS } from "./saved-filters";
import { cleanLine } from "./text-inputs";

export const customerStandings = ["coming_up", "not_paid"] as const;
export type CustomerStanding = (typeof customerStandings)[number];

export const customerLastJobs = ["this_month", "last_month", "over_6_months", "over_year"] as const;
export type CustomerLastJob = (typeof customerLastJobs)[number];

/** `last_job` and `name` first go the way people read them; each other one says which end comes first. */
export const customerOrders = [
  "last_job",
  "last_job_oldest",
  "name",
  "jobs",
  "jobs_fewest",
  "paid",
  "paid_least",
  "owes",
] as const;
export type CustomerOrder = (typeof customerOrders)[number];

/** Most picks of one list in one filter. */
const MAX_PICKS = 50;
/** $10,000,000: more than any customer pays. */
export const MAX_FILTER_CENTS = 1_000_000_000;
export const MAX_FILTER_JOBS = 100_000;

/** Both ends are in. At least one of them, and `from` not above `to`. */
const rangeOf = <T extends z.ZodType<number | string>>(end: T) =>
  z
    .strictObject({ from: end.optional(), to: end.optional() })
    .refine(({ from, to }) => from !== undefined || to !== undefined, "Send from, to or both")
    .refine(
      ({ from, to }) => from === undefined || to === undefined || from <= to,
      "from is not above to",
    );

const centsRange = rangeOf(z.int().min(0).max(MAX_FILTER_CENTS));
const ids = z.array(z.uuid()).min(1).max(MAX_PICKS);

/** The parts add up; the picks inside one part widen it. */
export const customerFiltersSchema = z.strictObject({
  standing: z
    .array(z.enum(customerStandings))
    .min(1)
    .max(customerStandings.length)
    .optional()
    .describe("coming_up: has an open job. not_paid: has a job closed and not paid"),
  lastJob: z
    // Years of four digits: Postgres reads each one.
    .union([
      z.enum(customerLastJobs),
      rangeOf(z.iso.date().refine((day) => day >= "1900", "1900 or later")),
    ])
    .optional()
    .describe("When lastJob was, by days of the business time zone; a customer without one is out"),
  jobCount: rangeOf(z.int().min(0).max(MAX_FILTER_JOBS)).optional().describe("pastJobCount"),
  paidCents: centsRange.optional().describe("spentCents; to 0 is who paid nothing yet"),
  owesCents: centsRange.optional().describe("owesCents, null taken as 0"),
  jobTypeIds: ids
    .optional()
    .describe(
      "jobTypeIds, cities and techIds ask for one job, not canceled, with one of each. An edited job type stands for its older versions too",
    ),
  cities: z
    .array(cleanLine(z.string().trim().min(1).max(100)))
    .min(1)
    .max(MAX_PICKS)
    .optional()
    .describe("As listCustomerFilterChoices says them, any case"),
  techIds: ids.optional().describe("Finds nobody without job.view_all"),
});

export type CustomerFilters = z.infer<typeof customerFiltersSchema>;

const notFound = {
  status: 404,
  code: "not_found",
  when: "The caller is not in the business, or access was turned off after the token was issued",
} as const;
const denied = {
  status: 403,
  code: "permission_denied",
  when: "The caller has no customer.view in businessId",
} as const;

const choiceSchema = z.object({ id: z.uuid(), name: z.string() });

export const listCustomerFilterChoices = defineRoute({
  id: "listCustomerFilterChoices",
  method: "get",
  path: "/v1/customers/filter-choices",
  tag: "customers",
  summary:
    "What the customers list can be filtered by: the job types, cities and techs of your jobs that are not canceled",
  access: "signed_in",
  noBusinessCheck:
    "Reads across the caller's businesses; a businessId is checked, and the database keeps only businesses where the caller has customer.view, live",
  query: z.object({
    businessId: z.uuid().optional().describe("Leave out for every business you are in (ADR 0010)"),
  }),
  response: {
    status: 200,
    schema: z.object({
      jobTypes: z.array(choiceSchema),
      cities: z
        .array(z.string())
        .describe("Known only for addresses picked from the suggestions; the 50 with most jobs"),
      techs: z.array(choiceSchema).describe("Empty without job.view_all"),
    }),
  },
  errors: [denied, notFound],
});

export type CustomerFilterChoices = z.infer<typeof listCustomerFilterChoices.response.schema>;

/** What a kept mix holds. */
const savedMix = {
  filters: customerFiltersSchema,
  order: z.enum(customerOrders).describe("The sort kept with it"),
};

export const savedCustomerFilterSchema = z.object({
  id: z.uuid(),
  businessId: z.uuid(),
  name: z.string(),
  ...savedMix,
  updatedAt: z.iso.datetime(),
});

export type SavedCustomerFilter = z.infer<typeof savedCustomerFilterSchema>;

export const listSavedCustomerFilters = defineRoute({
  id: "listSavedCustomerFilters",
  method: "get",
  path: "/v1/customers/saved-filters",
  tag: "customers",
  summary: "The customer filters you keep in one business, last changed first, unpaged",
  access: "customer.view",
  query: z.object({ businessId: z.uuid() }),
  response: {
    status: 200,
    schema: z.object({ savedFilters: z.array(savedCustomerFilterSchema).max(MAX_SAVED_FILTERS) }),
  },
  errors: [notFound],
});

export const saveCustomerFilters = defineRoute({
  id: "saveCustomerFilters",
  method: "post",
  path: "/v1/customers/saved-filters",
  tag: "customers",
  summary:
    "Keep customer filters and their order under a name in one business. Yours with the same name (case does not matter) are replaced, so sending it again answers the same",
  access: "customer.view",
  body: z.object({
    businessId: z.uuid(),
    name: cleanLine(z.string().trim().min(1).max(60)),
    ...savedMix,
  }),
  response: { status: 200, schema: z.object({ savedFilter: savedCustomerFilterSchema }) },
  errors: [
    notFound,
    {
      status: 422,
      code: "too_many_saved_filters",
      when: "You already keep MAX_SAVED_FILTERS (20) of them in this business and the name is new",
    },
  ],
});

export type SaveCustomerFilters = z.infer<typeof saveCustomerFilters.body>;

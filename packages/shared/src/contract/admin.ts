// The admin door (B680, ADR 0025). Every route under /v1/admin also passes the door in the API:
// an admin's row, and a 2-step code at most 12 hours old. Spec: agent-os/specs/2026-12-26-2140-admin-door
import { z } from "zod";
import { paidFeatureSchema, paidFeatures } from "../paid-features";
import { defineRoute, pageOf, pageQuerySchema, type RouteError } from "./route";
import { cleanLine, searchInput } from "./text-inputs";

const noBusinessCheck =
  "An admin is not a member of the businesses. The admin door checks the caller";

const doorErrors = [
  {
    status: 403,
    code: "second_step_needed",
    when: "The caller is an admin with no 2-step code in this session, or one over 12 hours old",
  },
  { status: 404, code: "not_found", when: "The caller is not an admin" },
] as const satisfies readonly RouteError[];

export const getAdminDoor = defineRoute({
  id: "getAdminDoor",
  method: "get",
  path: "/v1/admin/door",
  tag: "identity",
  summary:
    "Whether the caller may open the admin page now, and until when their 2-step code is good",
  access: "signed_in",
  noBusinessCheck,
  response: {
    status: 200,
    schema: z.object({
      codeUntil: z.iso.datetime().describe("After this time a new 2-step code is needed"),
    }),
  },
  errors: doorErrors,
});

// Businesses, a change for one business, plans and history (B681).
// Spec: agent-os/specs/2026-12-25-2350-paid-features/b681.md

const oneBusinessErrors = [
  doorErrors[0],
  {
    status: 404,
    code: "not_found",
    when: "The caller is not an admin, or no such business, or it is closed",
  },
] as const satisfies readonly RouteError[];

const changedSinceError = {
  status: 409,
  code: "changed_since",
  when: "It is not as the caller saw it any more. Nothing was saved; read it again",
} as const satisfies RouteError;

/** The most a month's limit can be: a typing mistake must not become a bill. */
export const ADMIN_LIMIT_MAX = 1_000_000;
/** The most a new number a day for all businesses together can be. More: by hand in the database. */
export const ADMIN_DAY_LIMIT_MAX = 20_000;
/** $10,000 a month. */
export const ADMIN_PRICE_CENTS_MAX = 1_000_000;
export const ADMIN_PLAN_NAME_MAX = 40;
export const ADMIN_REASON_MIN = 3;
export const ADMIN_REASON_MAX = 500;

/** Kept forever and shown in History only. Never a customer in it. */
const reasonInput = cleanLine(z.string().trim().max(ADMIN_REASON_MAX))
  // Counted as the database counts: one emoji is one character.
  .refine((value) => [...value].length >= ADMIN_REASON_MIN, "Say why, in 3 characters or more")
  .describe("Why. Kept in the history for good; never a customer");

const planKeySchema = z.string().regex(/^[a-z][a-z_]{0,39}$/);
const costMicrosSchema = z.int().min(0).describe("Estimate, in millionths of a dollar");
const monthLimitSchema = z.int().min(0).nullable().describe("Uses a month; null when it has none");

/** `stops`: at its limit it stops. `counts`: only counted, never stopped. */
export const featureKindSchema = z.enum(["stops", "counts"]);

/** What a business has instead of its plan's line. `plan`: the plan decides. */
export const businessFeatureChoiceSchema = z.enum(["plan", "on", "off"]);

const ownFeatureSchema = z.object({
  choice: businessFeatureChoiceSchema,
  monthLimit: monthLimitSchema,
  endsAt: z.iso.datetime().nullable().describe("Then the plan decides again; null: no end"),
});

/** What the caller saw. It goes to the database as it is, which reads no year 0000 and no bigger number. */
const seenFeatureSchema = ownFeatureSchema.extend({
  monthLimit: z.int().min(0).max(2_147_483_647).nullable(),
  endsAt: z.iso
    .datetime()
    .regex(/^(?!0000)/)
    .nullable(),
});

const planLineSchema = z.object({
  on: z.boolean(),
  monthLimit: monthLimitSchema,
  isSet: z.boolean().describe("False: the plan says nothing about it, so it is off"),
});

export const adminPlanSchema = z.object({
  key: planKeySchema,
  name: z.string(),
  visible: z.boolean(),
  priceCents: z.int().min(0).nullable().describe("A month; null: not set"),
  businesses: z.int().min(0).describe("How many open businesses are on it"),
  features: z.array(planLineSchema.extend({ key: paidFeatureSchema, kind: featureKindSchema })),
});
export type AdminPlan = z.infer<typeof adminPlanSchema>;

const businessHeadSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  createdAt: z.iso.datetime(),
  owner: z
    .object({ name: z.string().nullable(), email: z.string().nullable() })
    .nullable()
    .describe("The owner longest in the business; null when nobody owns it"),
  plan: z.object({ key: planKeySchema, name: z.string() }),
  costMicros: costMicrosSchema,
});

const usedSchema = z.int().min(0).describe("This UTC month");

export const adminBusinessRowSchema = businessHeadSchema.extend({
  features: z.array(
    z.object({
      key: paidFeatureSchema,
      on: z.boolean(),
      monthLimit: monthLimitSchema,
      used: usedSchema,
    }),
  ),
});
export type AdminBusinessRow = z.infer<typeof adminBusinessRowSchema>;

const switchValue = z.object({ paused: z.boolean(), dayLimit: z.int().min(1).nullable() });
const ownFeatureValue = ownFeatureSchema.extend({
  on: z.boolean().describe("What it came to, also when the plan decided"),
});
const planValue = adminPlanSchema.pick({ name: true, visible: true, priceCents: true }).extend({
  features: z.array(
    z.object({ key: paidFeatureSchema, on: z.boolean(), monthLimit: monthLimitSchema }),
  ),
});

export const adminChangeSchema = z.object({
  id: z.uuid(),
  at: z.iso.datetime(),
  by: z
    .object({ id: z.uuid(), email: z.string().nullable() })
    .nullable()
    .describe("The admin; null: by hand in the database"),
  business: z
    .object({ id: z.uuid(), name: z.string().nullable() })
    .nullable()
    .describe("null: for everyone"),
  reason: z.string(),
  change: z
    .discriminatedUnion("kind", [
      z.object({
        kind: z.literal("business_plan"),
        before: z.object({ plan: planKeySchema }),
        after: z.object({ plan: planKeySchema }),
      }),
      z.object({
        kind: z.literal("business_feature"),
        feature: paidFeatureSchema,
        before: ownFeatureValue,
        after: ownFeatureValue,
      }),
      z.object({
        kind: z.literal("plan"),
        plan: planKeySchema,
        before: planValue,
        after: planValue,
      }),
      z.object({
        kind: z.literal("switch"),
        feature: paidFeatureSchema,
        before: switchValue,
        after: switchValue,
      }),
    ])
    .nullable()
    .describe("null: a change this version can't read"),
});
export type AdminChange = z.infer<typeof adminChangeSchema>;

export const adminBusinessSchema = businessHeadSchema.extend({
  newMonthAt: z.iso.datetime().describe("When the counts start again at 0"),
  features: z.array(
    ownFeatureSchema.extend({
      key: paidFeatureSchema,
      kind: featureKindSchema,
      on: z.boolean().describe("What it comes to now"),
      plan: planLineSchema,
      used: usedSchema,
      costMicros: costMicrosSchema,
      costMicrosEach: costMicrosSchema,
      pausedSince: z.iso.datetime().nullable().describe("Paused for every business"),
    }),
  ),
  changes: pageOf(adminChangeSchema).describe("The newest; more with listAdminChanges"),
});
export type AdminBusiness = z.infer<typeof adminBusinessSchema>;

// POST, not GET: an owner's email must stay out of URLs and access logs.
export const searchAdminBusinesses = defineRoute({
  id: "searchAdminBusinesses",
  method: "post",
  path: "/v1/admin/businesses/search",
  tag: "billing",
  summary: "Open businesses with their plan, use and cost to us this month, the highest cost first",
  access: "signed_in",
  noBusinessCheck,
  body: z.object({
    q: searchInput.optional().describe("Part of the business's name or the owner's email"),
    limit: z.int().min(1).max(100).default(25),
    cursor: z.string().min(1).max(200).optional(),
  }),
  response: {
    status: 200,
    schema: pageOf(adminBusinessRowSchema).extend({
      newMonthAt: z.iso.datetime().describe("When the counts start again at 0"),
      totals: z
        .object({
          costMicros: costMicrosSchema,
          features: z.array(
            z.object({
              key: paidFeatureSchema,
              used: usedSchema,
              businessesOn: z.int().min(0),
            }),
          ),
          nearLimit: z.object({
            count: z.int().min(0).describe("Businesses at 80% or more of a feature that stops"),
            names: z.array(z.string()).max(3),
          }),
        })
        .describe("All open businesses, whatever was searched"),
    }),
  },
  errors: doorErrors,
});

export const getAdminBusiness = defineRoute({
  id: "getAdminBusiness",
  method: "get",
  path: "/v1/admin/businesses/{businessId}",
  tag: "billing",
  summary: "One business: owner, plan, each paid feature with its use, and the newest changes",
  access: "signed_in",
  noBusinessCheck,
  params: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: adminBusinessSchema },
  errors: oneBusinessErrors,
});

export const setBusinessPlan = defineRoute({
  id: "setBusinessPlan",
  method: "put",
  path: "/v1/admin/businesses/{businessId}/plan",
  tag: "billing",
  summary: "Move a business to another plan. Its own changes of a feature stay",
  access: "signed_in",
  noBusinessCheck,
  params: z.object({ businessId: z.uuid() }),
  body: z.object({
    plan: planKeySchema,
    reason: reasonInput,
    seen: z.object({ plan: planKeySchema }).describe("What the caller saw"),
  }),
  response: { status: 200, schema: adminBusinessSchema },
  errors: [...oneBusinessErrors, changedSinceError],
});

export const setBusinessFeature = defineRoute({
  id: "setBusinessFeature",
  method: "put",
  path: "/v1/admin/businesses/{businessId}/features/{key}",
  tag: "billing",
  summary: "Turn a paid feature on or off for one business, or back to what its plan says",
  access: "signed_in",
  noBusinessCheck,
  params: z.object({ businessId: z.uuid(), key: paidFeatureSchema }),
  body: ownFeatureSchema
    .extend({
      monthLimit: z.int().min(1).max(ADMIN_LIMIT_MAX).nullable(),
      reason: reasonInput,
      seen: seenFeatureSchema.describe("What the caller saw"),
    })
    .refine((own) => own.choice === "on" || own.monthLimit === null, {
      path: ["monthLimit"],
      message: "Only with on",
    })
    .refine((own) => own.choice !== "plan" || own.endsAt === null, {
      path: ["endsAt"],
      message: "Not with plan",
    }),
  response: { status: 200, schema: adminBusinessSchema },
  errors: [
    ...oneBusinessErrors,
    changedSinceError,
    {
      status: 409,
      code: "limit_needed",
      when: "On, for a feature that stops, with no limit a month",
    },
  ],
});

export const listAdminPlans = defineRoute({
  id: "listAdminPlans",
  method: "get",
  path: "/v1/admin/plans",
  tag: "billing",
  summary: "Every plan, hidden ones too, and what each gives. A handful, so no pages",
  access: "signed_in",
  noBusinessCheck,
  response: { status: 200, schema: z.object({ plans: z.array(adminPlanSchema) }) },
  errors: doorErrors,
});

export const listAdminChanges = defineRoute({
  id: "listAdminChanges",
  method: "get",
  path: "/v1/admin/changes",
  tag: "billing",
  summary: "Every change made here or by hand, newest first",
  access: "signed_in",
  noBusinessCheck,
  query: pageQuerySchema.extend({ businessId: z.uuid().optional() }),
  response: { status: 200, schema: pageOf(adminChangeSchema) },
  errors: doorErrors,
});

// Changing a plan, and the switches (B848).
// Spec: agent-os/specs/2026-12-25-2350-paid-features/b848.md

/** Every feature once, so a feature left out by mistake is never turned off. */
const everyFeature = <T extends z.ZodType<{ key: (typeof paidFeatures)[number] }>>(line: T) =>
  z
    .array(line)
    .refine(
      (lines) =>
        lines.length === paidFeatures.length &&
        new Set(lines.map(({ key }) => key)).size === paidFeatures.length,
      "Name every feature once",
    );

const planLineInput = z
  .object({
    key: paidFeatureSchema,
    on: z.boolean(),
    monthLimit: z.int().min(1).max(ADMIN_LIMIT_MAX).nullable(),
  })
  .refine((line) => line.on || line.monthLimit === null, {
    path: ["monthLimit"],
    message: "Only with on",
  });

export const setPlan = defineRoute({
  id: "setPlan",
  method: "put",
  path: "/v1/admin/plans/{key}",
  tag: "billing",
  summary: "Change what a plan gives. It works at once for every business on it",
  access: "signed_in",
  noBusinessCheck,
  params: z.object({ key: planKeySchema }),
  body: z.object({
    name: cleanLine(z.string().trim().min(1).max(ADMIN_PLAN_NAME_MAX)),
    visible: z.boolean().describe("Owners see the plan and its name"),
    priceCents: z
      .int()
      .min(0)
      .max(ADMIN_PRICE_CENTS_MAX)
      .nullable()
      .describe("A month; null: not set. Nobody is charged by it"),
    features: everyFeature(planLineInput),
    reason: reasonInput,
    seen: adminPlanSchema
      .pick({ name: true, visible: true, priceCents: true })
      .extend({
        features: everyFeature(
          z.object({ key: paidFeatureSchema, on: z.boolean(), monthLimit: monthLimitSchema }),
        ),
      })
      .describe("What the caller saw"),
  }),
  response: { status: 200, schema: z.object({ plans: z.array(adminPlanSchema) }) },
  errors: [
    doorErrors[0],
    { status: 404, code: "not_found", when: "The caller is not an admin, or no such plan" },
    changedSinceError,
    {
      status: 409,
      code: "limit_needed",
      when: "A feature that stops is on with no limit a month",
    },
  ],
});

export const adminSwitchSchema = z.object({
  key: paidFeatureSchema,
  kind: featureKindSchema,
  costMicrosEach: costMicrosSchema,
  pausedSince: z.iso.datetime().nullable().describe("Paused by an admin for every business"),
  dayLimit: switchValue.shape.dayLimit.describe(
    "All businesses together, a UTC day; null when it is only counted",
  ),
  usedToday: z.int().min(0).describe("All businesses together, this UTC day"),
  fullSince: z.iso
    .datetime()
    .nullable()
    .describe("Today's number is used up, so it is paused until newDayAt"),
});
export type AdminSwitch = z.infer<typeof adminSwitchSchema>;

const switchesSchema = z.object({
  newDayAt: z.iso.datetime().describe("The next midnight UTC"),
  features: z.array(adminSwitchSchema),
});

export const listAdminFeatures = defineRoute({
  id: "listAdminFeatures",
  method: "get",
  path: "/v1/admin/features",
  tag: "billing",
  summary: "The switch of each paid feature, its number a day and what was used today",
  access: "signed_in",
  noBusinessCheck,
  response: { status: 200, schema: switchesSchema },
  errors: doorErrors,
});

// Not capped by ADMIN_DAY_LIMIT_MAX here: a higher number set by hand must never block a pause.
const switchInput = z.object({ paused: z.boolean(), dayLimit: z.int32().min(1).nullable() });

export const setFeatureSwitch = defineRoute({
  id: "setFeatureSwitch",
  method: "put",
  path: "/v1/admin/features/{key}",
  tag: "billing",
  summary: "Pause a feature for every business or turn it back on, and set its number a day",
  access: "signed_in",
  noBusinessCheck,
  params: z.object({ key: paidFeatureSchema }),
  body: switchInput.extend({
    reason: reasonInput,
    seen: switchInput.describe("What the caller saw"),
  }),
  response: { status: 200, schema: switchesSchema },
  errors: [...doorErrors, changedSinceError],
});

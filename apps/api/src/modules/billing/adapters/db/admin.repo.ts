// Postgres side of the admin page (B681): the billing.admin_* functions (migration 20261230130000).
import {
  businessFeatureChoiceSchema,
  featureKindSchema,
  type PaidFeature,
  paidFeatureSchema,
} from "@jovi/shared";
import { z } from "zod";
import { type Db, type Query, utcTime } from "../../../../platform/db";
import { asAdmin } from "../../../../platform/http";
import type {
  AdminRepo,
  BusinessesAnswer,
  BusinessRead,
  ChangeEmails,
  ChangeRow,
  OwnFeature,
  WriteAnswer,
} from "../../application/ports";
import { readChange } from "../../domain/admin-change";

/** A deploy migrates first, so the database may know a feature this API does not: it is dropped. */
const known = <T extends { key: string }>(features: T[]) =>
  features.flatMap((feature) => {
    const key = paidFeatureSchema.safeParse(feature.key).data;
    return key ? [{ ...feature, key } satisfies { key: PaidFeature }] : [];
  });

const limit = z.number().nullable();
const head = {
  id: z.string(),
  name: z.string(),
  created_at: utcTime,
  owner: z.object({ name: z.string().nullable(), email: z.string().nullable() }).nullable(),
  plan: z.object({ key: z.string(), name: z.string() }),
  cost_micros: z.number(),
};

const businessesAnswer = z
  .object({
    items: z.array(
      z.object({
        ...head,
        features: z.array(
          z.object({ key: z.string(), is_on: z.boolean(), month_limit: limit, used: z.number() }),
        ),
      }),
    ),
    new_month_at: utcTime,
    totals: z.object({
      cost_micros: z.number(),
      features: z.array(z.object({ key: z.string(), used: z.number(), businesses_on: z.number() })),
      near_limit: z.object({ count: z.number(), names: z.array(z.string()) }),
    }),
  })
  .transform(
    ({ items, new_month_at, totals }): BusinessesAnswer => ({
      items: items.map(({ created_at, cost_micros, features, ...business }) => ({
        ...business,
        createdAt: created_at,
        costMicros: cost_micros,
        features: known(features).map(({ key, is_on, month_limit, used }) => ({
          key,
          on: is_on,
          monthLimit: month_limit,
          used,
        })),
      })),
      newMonthAt: new_month_at,
      totals: {
        costMicros: totals.cost_micros,
        features: known(totals.features).map(({ key, used, businesses_on }) => ({
          key,
          used,
          businessesOn: businesses_on,
        })),
        nearLimit: totals.near_limit,
      },
    }),
  );

const planLine = z
  .object({ is_on: z.boolean(), month_limit: limit, is_set: z.boolean() })
  .transform(({ is_on, month_limit, is_set }) => ({
    on: is_on,
    monthLimit: month_limit,
    isSet: is_set,
  }));

const businessAnswer = z
  .object({
    ...head,
    new_month_at: utcTime,
    features: z.array(
      z.object({
        key: z.string(),
        kind: featureKindSchema,
        is_on: z.boolean(),
        choice: businessFeatureChoiceSchema,
        month_limit: limit,
        ends_at: utcTime.nullable(),
        plan: planLine,
        used: z.number(),
        cost_micros: z.number(),
        cost_micros_each: z.number(),
        paused_since: utcTime.nullable(),
      }),
    ),
  })
  .transform(
    ({ created_at, cost_micros, new_month_at, features, ...rest }): BusinessRead["business"] => ({
      ...rest,
      createdAt: created_at,
      costMicros: cost_micros,
      newMonthAt: new_month_at,
      features: known(features).map((feature) => ({
        key: feature.key,
        kind: feature.kind,
        on: feature.is_on,
        choice: feature.choice,
        monthLimit: feature.month_limit,
        endsAt: feature.ends_at,
        plan: feature.plan,
        used: feature.used,
        costMicros: feature.cost_micros,
        costMicrosEach: feature.cost_micros_each,
        pausedSince: feature.paused_since,
      })),
    }),
  );

const plansAnswer = z.array(
  z
    .object({
      key: z.string(),
      name: z.string(),
      visible: z.boolean(),
      price_cents: z.number().nullable(),
      businesses: z.number(),
      features: z.array(
        z.object({
          key: z.string(),
          kind: featureKindSchema,
          is_on: z.boolean(),
          month_limit: limit,
          is_set: z.boolean(),
        }),
      ),
    })
    .transform(({ price_cents, features, ...plan }) => ({
      ...plan,
      priceCents: price_cents,
      features: known(features).map(({ key, kind, is_on, month_limit, is_set }) => ({
        key,
        kind,
        on: is_on,
        monthLimit: month_limit,
        isSet: is_set,
      })),
    })),
);

const savedChange = { what: z.string(), before: z.unknown(), after: z.unknown() };

const changesAnswer = z.array(
  z
    .object({
      id: z.string(),
      at: z.string(),
      by: z.object({ id: z.string(), email: z.string().nullable() }).nullable(),
      business: z.object({ id: z.string(), name: z.string().nullable() }).nullable(),
      reason: z.string(),
      ...savedChange,
    })
    .transform(
      ({ id, at, by, business, reason, ...saved }): ChangeRow => ({
        at,
        id,
        value: { id, at: utcTime.parse(at), by, business, reason, change: readChange(saved) },
      }),
    ),
);

const writeAnswer = z.object({
  outcome: z.enum([
    "saved",
    "not_found",
    "changed_since",
    "limit_needed",
    "no_limit_here",
    "unknown_plan",
  ]),
});

const answerOf = async (query: Query, call: string, params: unknown[]): Promise<unknown> => {
  const [row] = await query<{ answer: unknown }>(`select billing.${call} as answer`, params);
  return row?.answer ?? null;
};

// $n::text::timestamptz and ::text::jsonb: bound as they are, the driver would cut a time to
// milliseconds and send a text as one JSON string.
const readChanges = async (
  query: Query,
  sessionId: string | null,
  { businessId, before, rows }: Parameters<AdminRepo["changes"]>[1],
) =>
  changesAnswer.parse(
    await answerOf(
      query,
      "admin_changes_page($1::uuid, $2::uuid, $3::text::timestamptz, $4::uuid, $5)",
      [sessionId, businessId, before?.at ?? null, before?.id ?? null, rows],
    ),
  );

async function readBusiness(
  query: Query,
  sessionId: string | null,
  businessId: string,
  changeRows: number,
): Promise<BusinessRead | null> {
  const answer = await answerOf(query, "admin_business($1::uuid, $2::uuid)", [
    sessionId,
    businessId,
  ]);
  if (answer === null) return null;
  const changes = await readChanges(query, sessionId, {
    businessId,
    before: null,
    rows: changeRows,
  });
  return { business: businessAnswer.parse(answer), changes };
}

const seenJson = ({ choice, monthLimit, endsAt }: OwnFeature) =>
  JSON.stringify({ choice, month_limit: monthLimit, ends_at: endsAt });

export function createAdminRepo(db: Db): AdminRepo {
  /** The write, then the business as it is now, in one transaction. */
  const write = (
    caller: Parameters<AdminRepo["setPlan"]>[0],
    businessId: string,
    changeRows: number,
    call: string,
    params: unknown[],
  ) =>
    asAdmin(db, caller, async (query, sessionId): Promise<WriteAnswer> => {
      const { outcome } = writeAnswer.parse(
        await answerOf(query, call, [sessionId, businessId, ...params]),
      );
      if (outcome !== "saved") return { outcome };
      const read = await readBusiness(query, sessionId, businessId, changeRows);
      return read ? { outcome, read } : { outcome: "not_found" };
    });

  return {
    businesses: (caller, { q, after, rows }) =>
      asAdmin(db, caller, async (query, sessionId) =>
        businessesAnswer.parse(
          await answerOf(query, "admin_businesses($1::uuid, $2, $3::bigint, $4::uuid, $5)", [
            sessionId,
            q,
            after?.costMicros ?? null,
            after?.id ?? null,
            rows,
          ]),
        ),
      ),
    business: (caller, businessId, changeRows) =>
      asAdmin(db, caller, (query, sessionId) =>
        readBusiness(query, sessionId, businessId, changeRows),
      ),
    setPlan: (caller, { businessId, plan, reason, seen }, changeRows) =>
      write(
        caller,
        businessId,
        changeRows,
        "admin_set_business_plan($1::uuid, $2::uuid, $3, $4, $5)",
        [plan, reason, seen],
      ),
    setFeature: (caller, { businessId, feature, wish, reason, seen }, changeRows) =>
      write(
        caller,
        businessId,
        changeRows,
        `admin_set_business_feature($1::uuid, $2::uuid, $3, $4, $5::integer, $6::text::timestamptz,
                                    $7, $8::text::jsonb)`,
        [feature, wish.choice, wish.monthLimit, wish.endsAt, reason, seenJson(seen)],
      ),
    plans: (caller) =>
      asAdmin(db, caller, async (query, sessionId) =>
        plansAnswer.parse(await answerOf(query, "admin_plans($1::uuid)", [sessionId])),
      ),
    changes: (caller, ask) =>
      asAdmin(db, caller, (query, sessionId) => readChanges(query, sessionId, ask)),
  };
}

const emailFacts = z
  .object({
    email: z.string().nullable(),
    by: z.string().nullable(),
    at: z.string(),
    business: z.string().nullable(),
    ...savedChange,
  })
  .nullable();

export const createChangeEmails = (db: Db): ChangeEmails => ({
  facts: (changeId, adminId) =>
    db.asSystem(async (query) =>
      emailFacts.parse(
        await answerOf(query, "admin_change_email($1::uuid, $2::uuid)", [changeId, adminId]),
      ),
    ),
});

// Postgres side of job types: jobs.load_trade_pack (migration 20261213190000) and
// jobs.list_job_types (20261214120000).
import { fieldDefinitionSchema, type JobType, type TradePack } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { JobTypesReader } from "../../application/ports";

const jobTypeRow = z
  .object({
    id: z.string(),
    key: z.string(),
    name: z.string(),
    icon: z.string(),
    duration_minutes: z.int(),
    price_min_cents: z.int().nullable(),
    price_max_cents: z.int().nullable(),
    fields: z.array(fieldDefinitionSchema),
  })
  .transform(
    (t): JobType => ({
      id: t.id,
      key: t.key,
      name: t.name,
      icon: t.icon,
      durationMinutes: t.duration_minutes,
      priceMinCents: t.price_min_cents,
      priceMaxCents: t.price_max_cents,
      fields: t.fields,
    }),
  );

export interface JobTypesRepo extends JobTypesReader {
  /** Adds the pack's job types the business lacks; answers all its live job types. */
  loadTradePack(userId: string, businessId: string, pack: TradePack): Promise<JobType[]>;
}

export function createJobTypesRepo(db: Db): JobTypesRepo {
  return {
    loadTradePack: (userId, businessId, pack) =>
      db.asCaller(userId, async (query) => {
        const types = pack.jobTypes.map((type) => ({
          key: type.key,
          name: type.name,
          icon: type.icon,
          duration_minutes: type.durationMinutes,
          price_min_cents: type.priceMinCents,
          price_max_cents: type.priceMaxCents,
          fields: type.fields,
        }));
        // Sent as text: a string bound to a jsonb param is read as one JSON string, not an array.
        const [row] = await query<{ answer: unknown }>(
          "select jobs.load_trade_pack($1, $2, $3::text::jsonb) as answer",
          [businessId, pack.key, JSON.stringify(types)],
        );
        return z.array(jobTypeRow).parse(row?.answer);
      }),
    list: (userId, businessId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>("select jobs.list_job_types($1) as answer", [
          businessId,
        ]);
        return z.array(jobTypeRow).parse(row?.answer);
      }),
  };
}

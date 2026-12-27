// Postgres side of JobImportsRepo: jobs.import_facts, save_import, list_imports and undo_import
// (migration 20261231090000).
import type { JobImport } from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime as utc } from "../../../../platform/db";
import type { JobImportsRepo } from "../../application/ports";
import type { JobToSave } from "../../domain/import-picture";

const named = z.object({ id: z.uuid(), name: z.string() });
const factsRow = z
  .object({
    today: z.iso.date(),
    version: z.int(),
    team: z.array(named),
    job_types: z.array(named),
    known_phones: z.array(z.string()),
    saved: z.array(
      z.object({
        day: z.iso.date(),
        amount_cents: z.int(),
        phone: z.string().nullable(),
        customer: z.string().nullable(),
        address: z.string().nullable(),
      }),
    ),
  })
  .transform((f) => ({
    today: f.today,
    version: f.version,
    team: f.team,
    jobTypes: f.job_types,
    knownPhones: f.known_phones,
    saved: f.saved.map(({ amount_cents, ...one }) => ({ ...one, amountCents: amount_cents })),
  }));

const importRow = z
  .object({
    id: z.uuid(),
    file_name: z.string(),
    jobs: z.int(),
    charged_cents: z.int(),
    new_customers: z.int(),
    left_out_rows: z.int(),
    first_day: z.iso.date(),
    last_day: z.iso.date(),
    created_at: utc,
    created_by_name: z.string().nullable(),
  })
  .transform(
    (i): JobImport => ({
      id: i.id,
      fileName: i.file_name,
      jobs: i.jobs,
      chargedCents: i.charged_cents,
      newCustomers: i.new_customers,
      leftOutRows: i.left_out_rows,
      firstDay: i.first_day,
      lastDay: i.last_day,
      createdAt: i.created_at,
      createdByName: i.created_by_name,
    }),
  );

const savedAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("saved"), import: importRow }),
  z.object({ outcome: z.enum(["id_taken", "changed"]) }),
]);
const undoneAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("undone"), jobs: z.int(), customers: z.int() }),
  z.object({ outcome: z.literal("not_found") }),
]);

const rowOf = (job: JobToSave, n: number) => ({
  n,
  sheet: job.sheet,
  row: job.row,
  day: job.day,
  amount_cents: job.amountCents,
  quoted_cents: job.quotedCents,
  job_type_id: job.jobTypeId,
  new_type_name: job.newTypeName,
  phone: job.phone,
  customer: job.customer,
  address: job.address,
  notes: job.notes,
  tech_name: job.techName,
  tech_share_cents: job.techShareCents,
  parts_cents: job.partsCents,
  parts_by: job.partsBy,
});

/** Thousands of jobs in one save or undo; under the 30 seconds a request may take. */
const LONG_MS = "25000";

export function createJobImportsRepo(db: Db): JobImportsRepo {
  const ask = (userId: string, sql: string, values: unknown[], isLong = false) =>
    db.asCaller(userId, async (query) => {
      // Sent first, as a statement's own time is set before it starts.
      if (isLong) await query("select set_config('statement_timeout', $1, true)", [LONG_MS]);
      const [row] = await query<{ answer: unknown }>(`select ${sql} as answer`, values);
      return row?.answer;
    });
  return {
    facts: async (userId, { businessId, phones, firstDay, lastDay }) =>
      factsRow.parse(
        await ask(userId, "jobs.import_facts($1, $2, $3, $4)", [
          businessId,
          phones,
          firstDay,
          lastDay,
        ]),
      ),
    save: async (userId, { id, businessId, fileName, leftOutRows, version, jobs }) =>
      savedAnswer.parse(
        await ask(
          userId,
          "jobs.save_import($1, $2, $3::text::jsonb, $4::text::jsonb)",
          [
            id,
            businessId,
            JSON.stringify({ file_name: fileName, left_out_rows: leftOutRows, version }),
            JSON.stringify(jobs.map(rowOf)),
          ],
          true,
        ),
      ),
    list: async (userId, businessId) =>
      z.array(importRow).parse(await ask(userId, "jobs.list_imports($1)", [businessId])),
    undo: async (userId, businessId, importId) =>
      undoneAnswer.parse(
        await ask(userId, "jobs.undo_import($1, $2)", [businessId, importId], true),
      ),
  };
}

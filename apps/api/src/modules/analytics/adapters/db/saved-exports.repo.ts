// Postgres side of SavedExportsRepo: the analytics.exports functions (migration 20261220204100).
// Spec: agent-os/specs/2026-12-20-1910-large-export-queue
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { SavedExportRow, SavedExportsRepo } from "../../application/ports";

const exportRow = z
  .object({
    id: z.uuid(),
    business_id: z.uuid(),
    requested_by: z.uuid(),
    state: z.enum(["building", "ready", "failed"]),
    jobs: z.int(),
    created_at: z.string(),
    ready_at: z.string().nullable(),
    storage_path: z.string().nullable(),
  })
  .transform(
    (e): SavedExportRow => ({
      id: e.id,
      businessId: e.business_id,
      requestedBy: e.requested_by,
      state: e.state,
      jobs: e.jobs,
      createdAt: e.created_at,
      readyAt: e.ready_at,
      storagePath: e.storage_path,
    }),
  );

const startAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("started"), export: exportRow }),
  z.object({ outcome: z.enum(["taken", "too_many"]) }),
]);

const readAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("ok"), export: exportRow }),
  z.object({ outcome: z.literal("not_found") }),
]);

const finishAnswer = z.object({
  outcome: z.enum(["building", "ready", "failed", "not_found"]),
});

const toBuildAnswer = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("ok"),
    state: z.enum(["building", "ready", "failed"]),
    requested_by: z.uuid(),
    filters: z.unknown(),
    jobs: z.int(),
  }),
  z.object({ outcome: z.literal("not_found") }),
]);

/** The first column of a one-row answer, whatever its name. */
const firstValue = (rows: Record<string, unknown>[]) => {
  const [row] = rows;
  return row === undefined ? undefined : Object.values(row)[0];
};

export function createSavedExportsRepo(db: Db): SavedExportsRepo {
  return {
    start: (userId, { businessId, exportId, filters, jobs }) =>
      db.asCaller(userId, async (query) => {
        // $3::text::jsonb: the driver would send a bound string as one JSON string (learnings).
        const rows = await query(
          "select analytics.start_jobs_export($1, $2, $3::text::jsonb, $4) as answer",
          [businessId, exportId, JSON.stringify(filters), jobs],
        );
        return startAnswer.parse(firstValue(rows));
      }),
    read: (userId, businessId, exportId) =>
      db.asCaller(userId, async (query) => {
        const rows = await query("select analytics.read_export($1, $2) as answer", [
          businessId,
          exportId,
        ]);
        const answer = readAnswer.parse(firstValue(rows));
        return answer.outcome === "ok" ? answer.export : null;
      }),
    toBuild: (businessId, exportId) =>
      db.asSystem(async (query) => {
        const rows = await query("select analytics.export_to_build($1, $2) as answer", [
          businessId,
          exportId,
        ]);
        const answer = toBuildAnswer.parse(firstValue(rows));
        if (answer.outcome === "not_found") return null;
        return {
          state: answer.state,
          requestedBy: answer.requested_by,
          filters: answer.filters,
          jobs: answer.jobs,
        };
      }),
    recordRun: (userId, businessId, exportId, jobs) =>
      db.asCaller(userId, async (query) => {
        await query("select audit.record_queued_jobs_export($1, $2, $3)", [
          businessId,
          exportId,
          jobs,
        ]);
      }),
    finish: (businessId, exportId, sizeBytes) =>
      db.asSystem(async (query) => {
        const rows = await query("select analytics.finish_export($1, $2, $3) as answer", [
          businessId,
          exportId,
          sizeBytes,
        ]);
        return finishAnswer.parse(firstValue(rows)).outcome;
      }),
    fail: (businessId, exportId) =>
      db.asSystem(async (query) => {
        await query("select analytics.fail_export($1, $2) as answer", [businessId, exportId]);
      }),
  };
}

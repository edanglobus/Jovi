// Audit log port: who did what, when, and which columns changed (product-spec 8.6). Personal
// values are never kept, only "changed" (ADR 0011).
// The database writes most rows itself through triggers; record() is for actions that change no
// row, such as an export. Spec: agent-os/specs/2026-12-12-2315-audit-log
import { z } from "zod";
import type { Db } from "./db";
import { AppError } from "./errors";

// Column name to value, like a table row: the database masks it key by key (ADR 0011).
const row = z.record(z.string(), z.json());

/** Lower case dotted words, the same rule the database checks: `export.run`. */
export const auditEntrySchema = z.object({
  businessId: z.guid(),
  actorUserId: z.guid().nullable(),
  action: z.string().regex(/^[a-z0-9_]+(\.[a-z0-9_]+)+$/),
  tableName: z.string().min(1),
  rowId: z.guid(),
  before: row.nullable(),
  after: row.nullable(),
  device: z.string().nullable(),
});

export type AuditEntry = z.infer<typeof auditEntrySchema>;
export type RecordedAuditEntry = AuditEntry & { changedColumns: string[]; occurredAt: string };

/**
 * Append-only. The database keeps values only for columns of `tableName` listed as not personal in
 * `audit.columns`. The real adapter only writes exports (see createPostgresAuditLog).
 */
export interface AuditLog {
  record(entry: AuditEntry): Promise<void>;
}

/** Values become "changed": the fake has no column list, so it acts as if no key is listed. */
function mask(data: AuditEntry["before"]): AuditEntry["before"] {
  return data === null
    ? null
    : Object.fromEntries(Object.keys(data).map((key) => [key, "changed"]));
}

function keysOf(data: AuditEntry["before"]): string[] {
  return data === null ? [] : Object.keys(data);
}

/** For tests and local dev. Keeps copies, so callers can't change what was recorded. */
export function createInMemoryAuditLog(now: () => Date = () => new Date()) {
  const kept: RecordedAuditEntry[] = [];
  return {
    async record(entry: AuditEntry) {
      const valid = auditEntrySchema.parse(entry);
      const changedColumns = [...new Set([...keysOf(valid.before), ...keysOf(valid.after)])].sort();
      kept.push({
        ...structuredClone(valid),
        before: mask(valid.before),
        after: mask(valid.after),
        changedColumns,
        occurredAt: now().toISOString(),
      });
    },
    entries(): RecordedAuditEntry[] {
      return structuredClone(kept);
    },
  } satisfies AuditLog & { entries(): RecordedAuditEntry[] };
}

const count = z.number().int().nonnegative();

/**
 * The only entry the API may write itself: an export, by a person, with one count: its jobs, or
 * its tech lines (tech pay). Both go through the same door; the database keeps no value of it.
 */
const exportEntrySchema = z.object({
  businessId: z.guid(),
  actorUserId: z.guid(),
  action: z.literal("export.run"),
  after: z.union([z.strictObject({ jobs: count }), z.strictObject({ techs: count })]),
});

/**
 * Postgres side: `audit.record_export()` (migration 20261215053200), the only audit door granted
 * to jovi_api. The database takes the actor from the caller and checks the business is theirs,
 * so any other entry is refused here before it reaches the database.
 */
export function createPostgresAuditLog(db: Db): AuditLog {
  return {
    async record(entry) {
      const parsed = exportEntrySchema.safeParse(auditEntrySchema.parse(entry));
      if (!parsed.success) {
        throw new AppError({
          kind: "internal",
          code: "audit_entry_not_allowed",
          message: "The API may only record an export with its count",
        });
      }
      const e = parsed.data;
      await db.asCaller(e.actorUserId, (query) =>
        query("select audit.record_export($1, $2)", [
          e.businessId,
          "jobs" in e.after ? e.after.jobs : e.after.techs,
        ]),
      );
    },
  };
}

// Audit log port: who did what, when, and which columns changed (product-spec 8.6). Personal
// values are never kept, only "changed" (ADR 0011).
// The database writes most rows itself through triggers; record() is for actions that change no
// row, such as an export. Spec: agent-os/specs/2026-12-12-2315-audit-log
import { z } from "zod";
import type { Db } from "./db";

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
 * Append-only. The real adapter calls the database function `audit.record()`, which keeps values
 * only for columns of `tableName` listed as not personal in `audit.columns`.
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

/**
 * Postgres side: `audit.record()` (granted to jovi_api, migration 20261215041700). Runs as the
 * actor when there is one, so the entry and any trigger see the same person.
 */
export function createPostgresAuditLog(db: Db): AuditLog {
  return {
    async record(entry) {
      const e = auditEntrySchema.parse(entry);
      const params = [
        e.businessId,
        e.actorUserId,
        e.action,
        e.tableName,
        e.rowId,
        e.before === null ? null : JSON.stringify(e.before),
        e.after === null ? null : JSON.stringify(e.after),
        e.device,
      ];
      const text = "select audit.record($1, $2, $3, $4, $5, $6::text::jsonb, $7::text::jsonb, $8)";
      if (e.actorUserId === null) await db.asSystem((query) => query(text, params));
      else await db.asCaller(e.actorUserId, (query) => query(text, params));
    },
  };
}

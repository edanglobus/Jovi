// Audit log port: who did what, when, and which columns changed (product-spec 8.6). Personal
// values are never kept, only "changed" (ADR 0011).
// The database writes most rows itself through triggers; record() is for actions that change no
// row, such as an export. Spec: agent-os/specs/2026-12-12-2315-audit-log
import { z } from "zod";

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
 * `audit.columns`. Exports record through their own database doors (B268), so only the fake is left.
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

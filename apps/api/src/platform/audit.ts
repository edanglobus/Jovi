// Audit log port: who did what, when, with the row before and after (product-spec 8.6).
// The database writes most rows itself through triggers; record() is for actions that change no
// row, such as an export. Spec: agent-os/specs/2026-12-12-2315-audit-log
import { z } from "zod";

const json = z.json();

/** Lower case dotted words, the same rule the database checks: `export.run`. */
export const auditEntrySchema = z.object({
  businessId: z.uuid(),
  actorUserId: z.uuid().nullable(),
  action: z.string().regex(/^[a-z0-9_]+(\.[a-z0-9_]+)+$/),
  tableName: z.string().min(1),
  rowId: z.uuid(),
  before: json.nullable(),
  after: json.nullable(),
  device: z.string().nullable(),
});

export type AuditEntry = z.infer<typeof auditEntrySchema>;
export type RecordedAuditEntry = AuditEntry & { occurredAt: string };

/** Append-only. The real adapter calls the database function `audit.record()`. */
export interface AuditLog {
  record(entry: AuditEntry): Promise<void>;
}

/** For tests and local dev. Keeps copies, so callers can't change what was recorded. */
export function createInMemoryAuditLog(now: () => Date = () => new Date()) {
  const kept: RecordedAuditEntry[] = [];
  return {
    async record(entry: AuditEntry) {
      const valid = auditEntrySchema.parse(entry);
      kept.push(structuredClone({ ...valid, occurredAt: now().toISOString() }));
    },
    entries(): RecordedAuditEntry[] {
      return structuredClone(kept);
    },
  } satisfies AuditLog & { entries(): RecordedAuditEntry[] };
}

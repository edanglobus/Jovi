// B06 acceptance: API port. Spec: agent-os/specs/2026-12-12-2315-audit-log
import { describe, expect, it } from "vitest";
import { type AuditEntry, createInMemoryAuditLog } from "./audit";

const at = new Date("2026-12-12T23:15:00Z");
const entry = (): AuditEntry => ({
  businessId: "0193b3a0-0000-7000-8000-00000000000a",
  actorUserId: "0193b3a0-0000-7000-8000-0000000000a0",
  action: "export.run",
  tableName: "jobs.jobs",
  rowId: "0193b3a0-0000-7000-8000-0000000000c1",
  before: null,
  after: { rows: 12 },
  device: "iPhone 15",
});

describe("in-memory audit log", () => {
  it("Given an entry, when the in-memory audit log records it, then it keeps the entry with the time from the clock", async () => {
    const audit = createInMemoryAuditLog(() => at);

    await audit.record(entry());

    expect(audit.entries()).toEqual([{ ...entry(), occurredAt: at.toISOString() }]);
  });

  it("Given a recorded entry, when the caller changes its object afterward, then the kept entry does not change", async () => {
    const audit = createInMemoryAuditLog(() => at);
    const mine = entry();

    await audit.record(mine);
    mine.action = "import.run";
    (mine.after as { rows: number }).rows = 99;
    const kept = audit.entries();
    kept.pop();

    expect(audit.entries()).toEqual([{ ...entry(), occurredAt: at.toISOString() }]);
  });

  it.each(["Export Run", "export", "export.", ".run", "export run"])(
    "Given an entry with an action that is not lower case dotted words, when it is recorded, then it is rejected (%s)",
    async (action) => {
      const audit = createInMemoryAuditLog(() => at);

      await expect(audit.record({ ...entry(), action })).rejects.toThrow();
      expect(audit.entries()).toEqual([]);
    },
  );
});

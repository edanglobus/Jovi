// B06 acceptance: API port. Spec: agent-os/specs/2026-12-12-2315-audit-log
import { describe, expect, it } from "vitest";
import { type AuditEntry, createInMemoryAuditLog, createPostgresAuditLog } from "./audit";
import { createFakeDb } from "./db";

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

    await audit.record({ ...entry(), after: null });

    expect(audit.entries()).toEqual([
      { ...entry(), after: null, changedColumns: [], occurredAt: at.toISOString() },
    ]);
  });

  it('Given an entry with values, when the in-memory audit log records it, then each value is "changed" and the keys are its changed columns', async () => {
    const audit = createInMemoryAuditLog(() => at);

    await audit.record({
      ...entry(),
      before: { phone: "+15550000099" },
      after: { phone: "+15550000098" },
    });

    expect(audit.entries()[0]).toMatchObject({
      before: { phone: "changed" },
      after: { phone: "changed" },
      changedColumns: ["phone"],
    });
  });

  it("Given a recorded entry, when the caller changes its object afterward, then the kept entry does not change", async () => {
    const audit = createInMemoryAuditLog(() => at);
    const mine = entry();

    await audit.record(mine);
    mine.action = "import.run";
    (mine.after as { rows: number }).rows = 99;
    const kept = audit.entries();
    kept.pop();

    expect(audit.entries()[0]).toMatchObject({ action: "export.run", after: { rows: "changed" } });
  });

  it.each([
    ["a list", [1, 2]],
    ["a number", 12],
    ["a string", "rows"],
  ])(
    "Given before or after that is not an object, when it is recorded, then it is rejected (%s)",
    async (_name, value) => {
      const audit = createInMemoryAuditLog(() => at);
      // Cast: the type already forbids it; this checks the runtime guard for untyped callers.
      const bad = { ...entry(), after: value as unknown as AuditEntry["after"] };

      await expect(audit.record(bad)).rejects.toThrow();
      expect(audit.entries()).toEqual([]);
    },
  );

  it.each(["Export Run", "export", "export.", ".run", "export run"])(
    "Given an entry with an action that is not lower case dotted words, when it is recorded, then it is rejected (%s)",
    async (action) => {
      const audit = createInMemoryAuditLog(() => at);

      await expect(audit.record({ ...entry(), action })).rejects.toThrow();
      expect(audit.entries()).toEqual([]);
    },
  );
});

describe("postgres audit log", () => {
  const exportEntry = (): AuditEntry => ({ ...entry(), after: { jobs: 12 } });

  it("Given an export entry, when it is recorded, then audit.record_export runs as that person with only the business and the count", async () => {
    const db = createFakeDb(() => [{}]);

    await createPostgresAuditLog(db).record(exportEntry());

    expect(db.calls).toHaveLength(1);
    expect(db.calls[0]?.userId).toBe(entry().actorUserId);
    expect(db.calls[0]?.text).toContain("audit.record_export(");
    expect(db.calls[0]?.params).toEqual([entry().businessId, 12]);
  });

  it("Given a tech pay export entry with its tech count, when it is recorded, then audit.record_export runs with only the business and the count", async () => {
    const db = createFakeDb(() => [{}]);

    await createPostgresAuditLog(db).record({ ...entry(), after: { techs: 4 } });

    expect(db.calls).toHaveLength(1);
    expect(db.calls[0]?.text).toContain("audit.record_export(");
    expect(db.calls[0]?.params).toEqual([entry().businessId, 4]);
  });

  it.each([
    ["no actor", { actorUserId: null }],
    ["both counts", { after: { jobs: 12, techs: 4 } }],
    ["another action", { action: "job.erase" }],
    ["a value other than the count", { after: { jobs: 12, name: "Olive" } }],
  ])(
    "Given an entry with %s, when it is recorded, then it is refused and nothing reaches the database",
    async (_, change) => {
      const db = createFakeDb(() => [{}]);

      await expect(
        createPostgresAuditLog(db).record({ ...exportEntry(), ...change }),
      ).rejects.toMatchObject({ code: "audit_entry_not_allowed" });
      expect(db.calls).toHaveLength(0);
    },
  );
});

// Spec: agent-os/specs/2026-12-22-2100-estimate-by-hand
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDb, type TestDb } from "../../../../platform/testing";

/** Adds decided_how and decided_by, and fills decided_how on the rows decided before it. */
const BY_HAND_MIGRATION = "20261223000000_estimate_by_hand.sql";

describe("estimates decided before the by hand migration", () => {
  let old: TestDb;
  const businessId = randomUUID();

  beforeAll(async () => {
    old = await startTestDb({ stopBefore: BY_HAND_MIGRATION });
    // Rows only: no jobs behind them (foreign key triggers off), as the backfill reads one table.
    await old.admin.begin(async (tx) => {
      await tx`set local session_replication_role = replica`;
      await tx`
        insert into jobs.estimates (business_id, job_id, number, version, status, tax_basis_points,
                                    valid_days, subtotal_cents, tax_cents, total_cents, created_by,
                                    sent_at, valid_until, decided_at)
        select ${businessId}, gen_random_uuid(), 1000 + n, 1, status, 0, 30, 9000, 0, 9000,
               gen_random_uuid(), sent, sent + interval '30 days', decided
          from (values (1, 'draft', null::timestamptz, null::timestamptz),
                       (2, 'sent', now(), null),
                       (3, 'replaced', now(), null),
                       (4, 'approved', now(), now()),
                       (5, 'declined', now(), now())) as seed(n, status, sent, decided)`;
    });
    await old.migrateRest();
  }, 120_000);

  afterAll(async () => {
    await old?.stop();
  });

  it("Given estimates decided before this change, when the migration runs, then they get decided_how email_link and no decided_by, and undecided ones get neither", async () => {
    const rows = await old.admin`
      select status, decided_how, decided_by from jobs.estimates
       where business_id = ${businessId} order by number`;

    expect([...rows]).toEqual([
      { status: "draft", decided_how: null, decided_by: null },
      { status: "sent", decided_how: null, decided_by: null },
      { status: "replaced", decided_how: null, decided_by: null },
      { status: "approved", decided_how: "email_link", decided_by: null },
      { status: "declined", decided_how: "email_link", decided_by: null },
    ]);
  });
});

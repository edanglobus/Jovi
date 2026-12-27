// Spec: agent-os/specs/2026-12-25-2330-jobs-to-settle (B669). The route with a fake database that
// answers like ledger.jobs_to_settle. Which jobs are in it: jobs-to-settle.routes.db.test.ts and
// supabase/tests/jobs_to_settle.sql.
import type { ApiError, JobsToSettle } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const INVOICE = "0193b6a0-7c00-7000-8000-0000000000f1";

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["balance.view_all", "job.close"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["balance.view_own", "job.close"] } },
};

const row = {
  job_id: JOB,
  job_number: 1001,
  job_type_name: "Rekey",
  customer_name: "Grace Kim",
  address: "7 Cedar Ct",
  closed_at: "2026-12-19T19:50:00.123456+00:00",
  tech_id: ANN,
  tech_name: "Ann",
  tech_percent: 40,
  settled_at: null,
  both_open: true,
};

const invoiceJob = { ...row, cents: 9500, invoice: { id: INVOICE, number: 1034, days: 3 } };
const customers = {
  kind: "customers",
  tech_id: null,
  tech_name: null,
  total_cents: 9500,
  job_count: 1,
  settled_at: null,
  jobs: [invoiceJob],
};
const tech = {
  kind: "tech",
  tech_id: ANN,
  tech_name: "Ann",
  total_cents: -4750,
  job_count: 1,
  settled_at: "2026-12-18T22:00:00+00:00",
  jobs: [{ ...row, cents: -4750, invoice: null }],
};

const full = {
  outcome: "ok",
  counts: { all: 1, techs: 1, customers: 1 },
  totals: { techs_owe_cents: 4750, you_owe_cents: 0, customers_owe_cents: 9500 },
  groups: [customers, tech],
};

function setup(answer: unknown = full) {
  const db = createFakeDb((text) => (text.includes("jobs_to_settle") ? [{ answer }] : [{}]));
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const found = callers[token];
      if (!found) throw new Error("unknown test token");
      return found;
    },
    db,
  });
  const get = (businessId = BUSINESS, token = "olive") =>
    app.request(`/v1/jobs-to-settle?businessId=${businessId}`, {
      headers: { authorization: `Bearer ${token}` },
    });
  return { get, db };
}

const codeOf = async (response: Response) => ((await response.json()) as ApiError).error.code;

describe("GET /v1/jobs-to-settle", () => {
  it("Given a done job with entries after the tech's last settle-up, when the list opens, then it is under that tech with its amount", async () => {
    const { get, db } = setup();

    const response = await get();

    expect(response.status).toBe(200);
    const body = (await response.json()) as JobsToSettle;
    expect(body.counts).toEqual(full.counts);
    expect(body.totals).toEqual({ techsOweCents: 4750, youOweCents: 0, customersOweCents: 9500 });
    expect(body.groups[1]).toEqual({
      kind: "tech",
      techId: ANN,
      techName: "Ann",
      totalCents: -4750,
      jobCount: 1,
      settledAt: "2026-12-18T22:00:00.000Z",
      jobs: [
        {
          jobId: JOB,
          jobNumber: 1001,
          jobTypeName: "Rekey",
          customerName: "Grace Kim",
          address: "7 Cedar Ct",
          closedAt: "2026-12-19T19:50:00.123Z",
          techId: ANN,
          techName: "Ann",
          techPercent: 40,
          settledAt: null,
          bothOpen: true,
          cents: -4750,
          owes: "tech",
          invoice: null,
        },
      ],
    });
    expect(db.calls.map((call) => [call.userId, call.params])).toEqual([[OLIVE, [BUSINESS, 50]]]);
  });

  it("Given a done job with an unpaid invoice, when the list opens, then it is under Customers owe you, with its invoice and age", async () => {
    const { get } = setup();

    const response = await get();

    expect(response.status).toBe(200);
    const [group] = ((await response.json()) as JobsToSettle).groups;
    expect(group).toMatchObject({ kind: "customers", techId: null, totalCents: 9500 });
    expect(group?.jobs).toEqual([
      expect.objectContaining({
        cents: 9500,
        owes: "customer",
        invoice: { id: INVOICE, number: 1034, days: 3 },
      }),
    ]);
  });

  it("A1. Given the database answers an invoice with a tax, 0, null or without the field, when the list opens, then `invoice.taxCents` is the same, and left out when it was", async () => {
    const bare = invoiceJob.invoice;
    const taxes = [{ tax_cents: 500 }, { tax_cents: 0 }, { tax_cents: null }, {}];
    const jobs = taxes.map((tax) => ({ ...invoiceJob, invoice: { ...bare, ...tax } }));
    const { get } = setup({ ...full, groups: [{ ...customers, jobs }] });

    const body = (await (await get()).json()) as JobsToSettle;

    expect(body.groups[0]?.jobs.map((job) => job.invoice)).toStrictEqual([
      { ...bare, taxCents: 500 },
      { ...bare, taxCents: 0 },
      { ...bare, taxCents: null },
      bare,
    ]);
  });

  it("Given a job whose open entries sum to 0, then nobody owes; above 0 the business does", async () => {
    const line = (cents: number) => ({ ...row, cents, invoice: null });
    const { get } = setup({ ...full, groups: [{ ...tech, jobs: [line(0), line(5)] }] });

    const body = (await (await get()).json()) as JobsToSettle;

    expect(body.groups[0]?.jobs.map((job) => job.owes)).toEqual([null, "business"]);
  });

  it('Given no open money, when the list opens, then it says "All settled": no groups and every count 0', async () => {
    const nothing = {
      outcome: "ok",
      counts: { all: 0, techs: 0, customers: 0 },
      totals: { techs_owe_cents: 0, you_owe_cents: 0, customers_owe_cents: 0 },
      groups: [],
    };
    const { get } = setup(nothing);

    const response = await get();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      counts: nothing.counts,
      totals: { techsOweCents: 0, youOweCents: 0, customersOweCents: 0 },
      groups: [],
    });
  });

  it("Given a caller without `balance.view_all`, then 403, and the database is not asked", async () => {
    const { get, db } = setup();

    const response = await get(BUSINESS, "ann");

    expect(response.status).toBe(403);
    expect(await codeOf(response)).toBe("permission_denied");
    expect(db.calls).toHaveLength(0);
  });

  it("Given a caller without `job.close`, then that group is left out", async () => {
    const { get } = setup({
      ...full,
      counts: { all: 1, techs: 1, customers: 0 },
      totals: { ...full.totals, customers_owe_cents: null },
      groups: [tech],
    });

    const response = await get();

    expect(response.status).toBe(200);
    const body = (await response.json()) as JobsToSettle;
    expect(body.groups.map((group) => group.kind)).toEqual(["tech"]);
    expect(body.totals.customersOweCents).toBeNull();
  });

  it("Given another business, when it asks, then 404", async () => {
    const { get, db } = setup();

    const own = await get();
    const other = await get(OTHER_BUSINESS);

    expect([own.status, other.status]).toEqual([200, 404]);
    expect(db.calls.map((call) => call.params[0])).toEqual([BUSINESS]);
  });

  it("Given another business, when the database answers not found, then 404 `not_found`", async () => {
    const { get, db } = setup({ outcome: "not_found" });

    const response = await get();

    expect(response.status).toBe(404);
    expect(await codeOf(response)).toBe("not_found");
    expect(db.calls).toHaveLength(1);
  });

  it("Given a businessId that is not an id, then 400 `validation_failed`", async () => {
    const { get } = setup();

    const response = await get("x");

    expect(response.status).toBe(400);
    expect(await codeOf(response)).toBe("validation_failed");
  });
});

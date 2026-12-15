// B71 acceptance, API side: GET /v1/history/months and GET /v1/exports/settlements/{settlementId}
// through the app, with fakes. Which months, their numbers, the settlement state and who may read
// a settlement are decided by the database (supabase/tests/history_months.sql and
// settlement_export.sql); here a small fake database plays them.
// Spec: agent-os/specs/2026-12-15-0800-monthly-archive
// B210 adds average_cents per month: agent-os/specs/2026-12-15-1630-archive-avg-ticket
//
// Doors the builder must match:
// - months: one statement holding `analytics.history_months($1)`, $1 = businessId, answering
//   [{ answer: { time_zone, scope, months: [{ month, revenue_cents, jobs_done, average_cents,
//   business_profit_cents, earnings_cents, settlement }] } }], newest first. The API adds `years`.
// - export: one statement holding `analytics.settlement_export($1, $2)`, $1 = businessId,
//   $2 = settlementId, answering [{ answer }] with answer { outcome: "not_found" } or { outcome:
//   "ok", time_zone, tech_name, settlement (the row ledger.settlement_view answers), moves: [{ id,
//   job_id, kind, cents, created_at, job_type }] newest first, jobs: [{ id, closed_at, job_type,
//   customer_name, amount_cents, move_cents }] closed newest first }
// - sheets: Jobs [Closed, Job type, Customer, Amount, Tech move]; Moves [Date, Kind, Job type,
//   Amount]; Summary [Tech, Closed at, Moves, Jobs, Total], one row. Money cells are dollars as
//   numbers with the "#,##0.00" format; Closed and Date are in the business time zone
import type { ApiError, HistoryMonths, SettlementExport } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeSpreadsheetWriter } from "../../../../integrations/spreadsheet";
import { createInMemoryAuditLog } from "../../../../platform/audit";
import { createFakeDb, dbRefused } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const DINA = "0193b6a0-7c00-7000-8000-0000000000a3";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const SETTLEMENT = "0193b6a0-7c00-7000-8000-0000000000d1";
const DAN_SETTLEMENT = "0193b6a0-7c00-7000-8000-0000000000d2";
const BOB_SETTLEMENT = "0193b6a0-7c00-7000-8000-0000000000d9";
const JOB_1 = "0193b6a0-7c00-7000-8000-0000000000c1";
const JOB_2 = "0193b6a0-7c00-7000-8000-0000000000c2";
const MONEY_FORMAT = "#,##0.00";

const callers: Record<string, Caller> = {
  olive: {
    userId: OLIVE,
    businesses: {
      [BUSINESS]: [
        "analytics.view_all",
        "job.view_all",
        "balance.view_all",
        "balance.view_own",
        "settlement.manage",
      ],
    },
  },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept", "job.close", "balance.view_own"] } },
  // Matrix "Export to Excel: dispatcher no": no balance.view_own.
  dina: { userId: DINA, businesses: { [BUSINESS]: ["job.create", "job.assign", "job.view_all"] } },
};

const month = (m: string, parts: Record<string, unknown> = {}) => ({
  month: m,
  revenue_cents: 0,
  jobs_done: 0,
  average_cents: null,
  business_profit_cents: 0,
  earnings_cents: null,
  settlement: "closed",
  ...parts,
});

const monthsAnswer = {
  time_zone: "America/New_York",
  scope: "business",
  months: [
    month("2026-11", {
      revenue_cents: 1842000,
      jobs_done: 142,
      average_cents: 12972,
      business_profit_cents: 987000,
      settlement: "open",
    }),
    month("2026-10", {
      revenue_cents: 35025,
      jobs_done: 2,
      average_cents: 17513,
      business_profit_cents: 21015,
    }),
    month("2026-09"),
  ],
};

/** Ann's settlement: 3 moves on 2 jobs. c1 $183.75 closed 23:30 Oct 31 in New York (03:30Z Nov 1). */
const settlementRow = {
  id: SETTLEMENT,
  business_id: BUSINESS,
  tech_id: ANN,
  amount_cents: 7950,
  entry_count: 3,
  closed_at: "2026-11-06T22:00:00.123456+00:00",
  closed_by: OLIVE,
};

const exportAnswer = {
  outcome: "ok",
  time_zone: "America/New_York",
  tech_name: "Ann",
  settlement: settlementRow,
  moves: [
    {
      id: "0193b6a0-7c00-7000-8000-0000000000e3",
      job_id: JOB_2,
      kind: "job",
      cents: 1600,
      created_at: "2026-11-05T15:00:00+00:00",
      job_type: "Rekey",
    },
    {
      id: "0193b6a0-7c00-7000-8000-0000000000e2",
      job_id: JOB_1,
      kind: "correction",
      cents: -1000,
      created_at: "2026-11-03T15:00:00+00:00",
      job_type: "Car lockout",
    },
    {
      id: "0193b6a0-7c00-7000-8000-0000000000e1",
      job_id: JOB_1,
      kind: "job",
      cents: 7350,
      created_at: "2026-11-01T03:30:00+00:00",
      job_type: "Car lockout",
    },
  ],
  jobs: [
    {
      id: JOB_2,
      closed_at: "2026-11-05T15:00:00+00:00",
      job_type: "Rekey",
      customer_name: "Bea Moss",
      amount_cents: 4000,
      move_cents: 1600,
    },
    {
      id: JOB_1,
      closed_at: "2026-11-01T03:30:00+00:00",
      job_type: "Car lockout",
      customer_name: "Carla Ruiz",
      amount_cents: 18375,
      move_cents: 6350,
    },
  ],
};

const viewAnswer = {
  outcome: "ok",
  settlement: settlementRow,
  entries: exportAnswer.moves.map((m) => ({
    id: m.id,
    tech_id: ANN,
    job_id: m.job_id,
    kind: m.kind,
    cents: m.cents,
    created_by: ANN,
    created_at: m.created_at,
  })),
};

function setup(options: { months?: unknown; exported?: unknown; refuse?: boolean } = {}) {
  const db = createFakeDb((text, params) => {
    if (options.refuse) throw dbRefused("only an active member of the business reads its months");
    if (text.includes("history_months")) return [{ answer: options.months ?? monthsAnswer }];
    if (text.includes("settlement_export")) {
      // The database says who may read which settlement: only Ann's is found here.
      if (params[0] !== BUSINESS || params[1] !== SETTLEMENT)
        return [{ answer: { outcome: "not_found" } }];
      return [{ answer: options.exported ?? exportAnswer }];
    }
    if (text.includes("settlement_view")) return [{ answer: viewAnswer }];
    return [{}];
  });
  const spreadsheet = createFakeSpreadsheetWriter();
  const audit = createInMemoryAuditLog();
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const found = callers[token];
      if (!found) throw new Error("unknown test token");
      return found;
    },
    db,
    spreadsheet,
    audit,
  });
  const get = (path: string, token: string | null = "olive") =>
    app.request(path, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  const listMonths = (businessId: string = BUSINESS, token: string | null = "olive") =>
    get(`/v1/history/months?businessId=${businessId}`, token);
  const exportSettlement = (
    settlementId: string = SETTLEMENT,
    { businessId = BUSINESS, token = "olive" as string | null } = {},
  ) => get(`/v1/exports/settlements/${settlementId}?businessId=${businessId}`, token);
  const sheet = (name: string) => {
    const found = spreadsheet.built.at(-1)?.sheets.find((s) => s.name === name);
    if (!found) throw new Error(`no ${name} sheet was built`);
    return found;
  };
  const cell = (name: string, row: number, column: string) => {
    const found = sheet(name);
    return found.rows[row]?.[found.columns.indexOf(column)];
  };
  return { db, spreadsheet, audit, get, listMonths, exportSettlement, sheet, cell };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("GET /v1/history/months", () => {
  it("given a business created in 2026-09 and today in 2026-11, when the owner lists months, then the answer has 2026-11, 2026-10, 2026-09 in that order, a month with no job included with zeros", async () => {
    const { listMonths, db } = setup();

    const response = await listMonths();

    expect(response.status).toBe(200);
    const body = (await response.json()) as HistoryMonths;
    expect(body.months.map((m) => m.month)).toEqual(["2026-11", "2026-10", "2026-09"]);
    expect(body.months[2]).toEqual({
      month: "2026-09",
      revenueCents: 0,
      jobsDone: 0,
      averageCents: null,
      businessProfitCents: 0,
      earningsCents: null,
      settlement: "closed",
    });
    expect(body.timeZone).toBe("America/New_York");
    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS] });
    expect(db.calls[0]?.text).toContain("analytics.history_months($1)");
  });

  it("given done jobs of $50.00 and $300.25 closed in 2026-10 and a canceled job, when the owner lists months, then 2026-10 has revenueCents 35025, jobsDone 2 and businessProfitCents equal to getMonthInsights for 2026-10", async () => {
    const { listMonths } = setup();

    const response = await listMonths();

    const body = (await response.json()) as HistoryMonths;
    expect(body.scope).toBe("business");
    expect(body.months.find((m) => m.month === "2026-10")).toEqual({
      month: "2026-10",
      revenueCents: 35025,
      jobsDone: 2,
      averageCents: 17513,
      businessProfitCents: 21015,
      earningsCents: null,
      settlement: "closed",
    });
  });

  it("given the database answers average_cents 17513 for 2026-10, when the owner lists months, then 2026-10 has averageCents 17513", async () => {
    const { listMonths } = setup();

    const response = await listMonths();

    expect(response.status).toBe(200);
    const body = (await response.json()) as HistoryMonths;
    expect(body.months.find((m) => m.month === "2026-10")?.averageCents).toBe(17513);
  });

  it("given the database answers average_cents null for a month, when the months are listed, then its averageCents is null", async () => {
    const { listMonths } = setup();

    const response = await listMonths();

    expect(response.status).toBe(200);
    const body = (await response.json()) as HistoryMonths;
    const september = body.months.find((m) => m.month === "2026-09");
    expect(september).toHaveProperty("averageCents", null);
  });

  it("given months in 2025 and 2026, when listed, then the years lines have no average (unchanged)", async () => {
    const { listMonths } = setup({
      months: {
        ...monthsAnswer,
        months: [
          month("2026-02", { revenue_cents: 10000, jobs_done: 3, average_cents: 3333 }),
          month("2025-12", { revenue_cents: 8000, jobs_done: 2, average_cents: 4000 }),
        ],
      },
    });

    const response = await listMonths();

    expect(response.status).toBe(200);
    const body = (await response.json()) as HistoryMonths;
    expect(body.years).toEqual([
      { year: 2026, revenueCents: 10000, jobsDone: 3 },
      { year: 2025, revenueCents: 8000, jobsDone: 2 },
    ]);
    expect(body.years.every((y) => !("averageCents" in y))).toBe(true);
  });

  it("given months in 2025 and 2026, when listed, then years has 2026 then 2025, each the sum of its months' revenue and jobs", async () => {
    const { listMonths } = setup({
      months: {
        ...monthsAnswer,
        months: [
          month("2026-02", { revenue_cents: 10000, jobs_done: 3 }),
          month("2026-01", { revenue_cents: 2550, jobs_done: 1 }),
          month("2025-12", { revenue_cents: 8000, jobs_done: 2 }),
          month("2025-11"),
        ],
      },
    });

    const response = await listMonths();

    const body = (await response.json()) as HistoryMonths;
    expect(body.years).toEqual([
      { year: 2026, revenueCents: 12550, jobsDone: 4 },
      { year: 2025, revenueCents: 8000, jobsDone: 2 },
    ]);
  });

  it("given a month with settlement open or closed in the database answer, when listed, then the API answers it as is", async () => {
    const { listMonths } = setup();

    const response = await listMonths();

    const body = (await response.json()) as HistoryMonths;
    expect(body.months.map((m) => m.settlement)).toEqual(["open", "closed", "closed"]);
  });
});

describe("GET /v1/history/months errors", () => {
  it("given a businessId that is not a uuid, when months are listed, then 400 validation_failed with path businessId", async () => {
    const { listMonths, db } = setup();

    const response = await listMonths("nope");

    expect(response.status).toBe(400);
    const error = await errorOf(response);
    expect(error.code).toBe("validation_failed");
    expect(error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "businessId" })]),
    );
    expect(db.calls).toHaveLength(0);
  });

  it("given no token, when months are listed, then 401 not_signed_in", async () => {
    const { listMonths } = setup();

    const response = await listMonths(BUSINESS, null);

    expect(response.status).toBe(401);
    expect((await errorOf(response)).code).toBe("not_signed_in");
  });
});

describe("GET /v1/history/months permissions", () => {
  it("given a tech, when they list months, then scope is own, numbers count only their jobs with earningsCents, and businessProfitCents is null", async () => {
    const { listMonths, db } = setup({
      months: {
        time_zone: "America/New_York",
        scope: "own",
        months: [
          month("2026-10", {
            revenue_cents: 5000,
            jobs_done: 1,
            average_cents: 5000,
            business_profit_cents: null,
            earnings_cents: 2000,
          }),
        ],
      },
    });

    const response = await listMonths(BUSINESS, "ann");

    expect(response.status).toBe(200);
    const body = (await response.json()) as HistoryMonths;
    expect(body.scope).toBe("own");
    expect(body.months[0]).toMatchObject({
      revenueCents: 5000,
      jobsDone: 1,
      businessProfitCents: null,
      earningsCents: 2000,
    });
    expect(db.calls[0]?.userId).toBe(ANN);
  });

  it("given a tech, when they list months, then scope is own and averageCents counts only their jobs", async () => {
    const { listMonths, db } = setup({
      months: {
        time_zone: "America/New_York",
        scope: "own",
        months: [
          month("2026-10", {
            revenue_cents: 5000,
            jobs_done: 1,
            average_cents: 5000,
            business_profit_cents: null,
            earnings_cents: 2000,
          }),
        ],
      },
    });

    const response = await listMonths(BUSINESS, "ann");

    expect(response.status).toBe(200);
    const body = (await response.json()) as HistoryMonths;
    expect(body.scope).toBe("own");
    expect(body.months[0]?.averageCents).toBe(5000);
    expect(db.calls[0]?.userId).toBe(ANN);
  });

  it("given a user of business A, when they list months with businessId of business B, then 404 not_found", async () => {
    const { listMonths, db } = setup({ refuse: true });

    const response = await listMonths(OTHER_BUSINESS);

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    // The token already says "not a member": the database is not asked.
    expect(db.calls).toHaveLength(0);
  });

  it("given an owner turned off in the business after the token was issued, when they list months, then 404 not_found", async () => {
    const { listMonths, db } = setup({ refuse: true });

    const response = await listMonths(BUSINESS, "olive");

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls.some((c) => c.text.includes("analytics.history_months"))).toBe(true);
  });
});

describe("GET /v1/exports/settlements/{settlementId}", () => {
  it("given a closed settlement of 3 moves on 2 jobs, when the owner exports it, then the Jobs sheet has 2 rows and the Moves sheet 3 rows, newest first", async () => {
    const { exportSettlement, sheet, db } = setup();

    const response = await exportSettlement();

    expect(response.status).toBe(200);
    const body = (await response.json()) as SettlementExport;
    expect(body.jobs).toBe(2);
    expect(sheet("Jobs").columns).toEqual([
      "Closed",
      "Job type",
      "Customer",
      "Amount",
      "Tech move",
    ]);
    expect(sheet("Jobs").rows.map((r) => r[1])).toEqual(["Rekey", "Car lockout"]);
    expect(sheet("Moves").columns).toEqual(["Date", "Kind", "Job type", "Amount"]);
    expect(sheet("Moves").rows.map((r) => r[3])).toEqual([16, -10, 73.5]);
    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS, SETTLEMENT] });
    expect(db.calls[0]?.text).toContain("analytics.settlement_export($1, $2)");
  });

  it("given a settlement, when exported, then settlement equals what getSettlement answers and the Summary Total and the Moves sum equal settlement.amountCents", async () => {
    const { exportSettlement, get, sheet, cell } = setup();

    const exported = (await (await exportSettlement()).json()) as SettlementExport;
    const viewed = (await (
      await get(`/v1/settlements/${SETTLEMENT}?businessId=${BUSINESS}`)
    ).json()) as { settlement: unknown };

    expect(exported.settlement).toEqual(viewed.settlement);
    expect(exported.mimeType).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    expect(exported.fileBase64.length).toBeGreaterThan(0);
    expect(sheet("Summary").columns).toEqual(["Tech", "Closed at", "Moves", "Jobs", "Total"]);
    expect(sheet("Summary").rows).toHaveLength(1);
    expect(cell("Summary", 0, "Total")).toBe(79.5);
    const movesSum = sheet("Moves").rows.reduce(
      (sum, r) => sum + Math.round(Number(r[3]) * 100),
      0,
    );
    expect(movesSum).toBe(exported.settlement.amountCents);
    expect(cell("Summary", 0, "Moves")).toBe(3);
    expect(cell("Summary", 0, "Jobs")).toBe(2);
    expect(cell("Summary", 0, "Tech")).toBe("Ann");
  });

  it("given a job move of $73.50 and a correction of -$10.00 on the same job, when exported, then that job's Tech move cell reads 63.50 and the Moves sheet shows 73.50 and -10.00", async () => {
    const { exportSettlement, sheet, cell } = setup();

    await exportSettlement();

    expect(cell("Jobs", 1, "Tech move")).toBe(63.5);
    expect(sheet("Jobs").formats?.["Tech move"]).toBe(MONEY_FORMAT);
    const carLockout = sheet("Moves").rows.filter((r) => r[2] === "Car lockout");
    expect(carLockout.map((r) => [r[1], r[3]])).toEqual([
      ["Correction", -10],
      ["Job", 73.5],
    ]);
    expect(sheet("Moves").formats?.Amount).toBe(MONEY_FORMAT);
  });

  it("given a settled job, when exported, then its row shows closed date in the business time zone, job type, customer and the amount in dollars with 2 decimals", async () => {
    const { exportSettlement, sheet, cell } = setup();

    await exportSettlement();

    expect(String(cell("Jobs", 1, "Closed"))).toMatch(/^2026-10-31/);
    expect(cell("Jobs", 1, "Job type")).toBe("Car lockout");
    expect(cell("Jobs", 1, "Customer")).toBe("Carla Ruiz");
    expect(cell("Jobs", 1, "Amount")).toBe(183.75);
    expect(sheet("Jobs").formats?.Amount).toBe(MONEY_FORMAT);
  });

  it("given an export, when it is done, then one export.run audit entry for the business is recorded with the caller, and no personal value", async () => {
    const { exportSettlement, audit } = setup();

    await exportSettlement();

    const entries = audit.entries().filter((e) => e.action === "export.run");
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ businessId: BUSINESS, actorUserId: OLIVE });
    expect(JSON.stringify(entries)).not.toMatch(/Carla|Bea|Ann/);
  });

  it("given an export, when it is done, then the export.run audit entry names the settlement as its row", async () => {
    const { exportSettlement, audit } = setup();

    await exportSettlement();

    const entries = audit.entries().filter((e) => e.action === "export.run");
    expect(entries[0]).toMatchObject({ tableName: "ledger.settlements", rowId: SETTLEMENT });
  });

  it("given a settlement exported twice, when compared, then no ledger, settlement or job row changed (read-only)", async () => {
    const { exportSettlement, db } = setup();

    await exportSettlement();
    await exportSettlement();

    const writes = db.calls.filter((c) => /\b(insert|update|delete)\b/i.test(c.text));
    expect(writes).toEqual([]);
    expect(db.calls.filter((c) => c.text.includes("settlement_export"))).toHaveLength(2);
  });
});

describe("GET /v1/exports/settlements/{settlementId} errors", () => {
  it("given a settlementId that is not a uuid, when exported, then 400 validation_failed with path settlementId", async () => {
    const { exportSettlement, db } = setup();

    const response = await exportSettlement("nope");

    expect(response.status).toBe(400);
    const error = await errorOf(response);
    expect(error.code).toBe("validation_failed");
    expect(error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "settlementId" })]),
    );
    expect(db.calls).toHaveLength(0);
  });

  it("given no settlement with that id in the business, when exported, then 404 not_found", async () => {
    const { exportSettlement, spreadsheet, audit, db } = setup();

    const response = await exportSettlement("0193b6a0-7c00-7000-8000-0000000000d8");

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls.some((c) => c.text.includes("analytics.settlement_export"))).toBe(true);
    expect(spreadsheet.built).toHaveLength(0);
    expect(audit.entries()).toHaveLength(0);
  });

  it("given no token, when exported, then 401 not_signed_in", async () => {
    const { exportSettlement } = setup();

    const response = await exportSettlement(SETTLEMENT, { token: null });

    expect(response.status).toBe(401);
    expect((await errorOf(response)).code).toBe("not_signed_in");
  });
});

describe("GET /v1/exports/settlements/{settlementId} permissions", () => {
  it("given a tech, when they export their own settlement, then they get the file", async () => {
    const { exportSettlement, db } = setup();

    const response = await exportSettlement(SETTLEMENT, { token: "ann" });

    expect(response.status).toBe(200);
    const body = (await response.json()) as SettlementExport;
    expect(body.settlement.techId).toBe(ANN);
    expect(body.fileBase64.length).toBeGreaterThan(0);
    expect(db.calls[0]?.userId).toBe(ANN);
  });

  it("given a tech, when they export another tech's settlement, then 404 not_found", async () => {
    const { exportSettlement, db } = setup();

    const response = await exportSettlement(DAN_SETTLEMENT, { token: "ann" });

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls.some((c) => c.text.includes("analytics.settlement_export"))).toBe(true);
  });

  it("given a tech's own settled job closed 24 hours ago or more, when they export the settlement, then its Customer cell is empty", async () => {
    const { exportSettlement, cell } = setup({
      exported: {
        ...exportAnswer,
        jobs: exportAnswer.jobs.map((j) => (j.id === JOB_1 ? { ...j, customer_name: null } : j)),
      },
    });

    await exportSettlement(SETTLEMENT, { token: "ann" });

    expect([null, ""]).toContain(cell("Jobs", 1, "Customer"));
    expect(cell("Jobs", 0, "Customer")).toBe("Bea Moss");
  });

  it("given a user of business A, when they export with businessId of business B, then 404 not_found", async () => {
    const { exportSettlement } = setup();

    const response = await exportSettlement(BOB_SETTLEMENT, { businessId: OTHER_BUSINESS });

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
  });

  it("given a dispatcher without balance.view_own, when they export a settlement, then 403 permission_denied", async () => {
    const { exportSettlement, spreadsheet, audit, db } = setup();

    const response = await exportSettlement(SETTLEMENT, { token: "dina" });

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(db.calls).toHaveLength(0);
    expect(spreadsheet.built).toHaveLength(0);
    expect(audit.entries()).toHaveLength(0);
  });

  it("given a user of business A, when they export a settlement of business B with businessId of A, then 404 not_found", async () => {
    const { exportSettlement, db } = setup();

    const response = await exportSettlement(BOB_SETTLEMENT);

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls.some((c) => c.text.includes("analytics.settlement_export"))).toBe(true);
  });
});

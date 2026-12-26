// B239 acceptance, API side: POST /v1/exports/compare through the app, with fakes. The month
// numbers (analytics.month_numbers), the job list (jobs.search_jobs) and who sees what are decided
// by the database; here a small fake database plays them.
// Spec: agent-os/specs/2026-12-18-2130-compare-export
//
// Doors the builder must match:
// - the route is served by `createApp` (wired in the analytics door and `app.ts`)
// - one statement per month holding `analytics.month_numbers`, $1 = businessId, $2 = month,
//   answering [{ answer }] as getMonthInsights; an answer with scope `own` is 403, no file
// - each month's jobs through `jobs.search_jobs(` ($1 business, $3 statuses, $10 from, $11 to,
//   $13 after id, $14 page size), as the jobs export reads them
// - B268: the audit row goes through the export's own database door, before the file is built:
//   one statement holding `audit.record_compare_export($1, $2)`, $1 = businessId, $2 = both
//   months' job count, as the caller. It raises 42501 when the caller lost export.run,
//   job.view_all or analytics.view_all live (API: 403 permission_denied, no file). The old
//   `audit.record_export` door is gone (B269).
//   Spec: agent-os/specs/2026-12-19-0230-export-audit-doors
import { type ApiError, type CompareExport, EXPORT_MAX_JOBS } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeSpreadsheetWriter } from "../../../../integrations/spreadsheet";
import { createFakeDb, dbRefused } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const DINA = "0193b6a0-7c00-7000-8000-0000000000d0";
const NINA = "0193b6a0-7c00-7000-8000-0000000000d2";
const VERA = "0193b6a0-7c00-7000-8000-0000000000d1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const CUSTOMER = "0193b6a0-7c00-7000-8000-0000000000c1";
const jobId = (n: number) => `0193b6a0-7c00-7000-8000-${String(n).padStart(12, "1")}`;

const OWNER = ["analytics.view_all", "export.run", "job.view_all"] as const;

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: OWNER } },
  // A tech: own jobs only.
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept", "job.update_status"] } },
  // export.run and job.view_all, no analytics.view_all.
  dina: { userId: DINA, businesses: { [BUSINESS]: ["export.run", "job.view_all"] } },
  // analytics.view_all and export.run, no job.view_all.
  nina: { userId: NINA, businesses: { [BUSINESS]: ["analytics.view_all", "export.run"] } },
  // analytics.view_all and job.view_all, no export.run.
  vera: { userId: VERA, businesses: { [BUSINESS]: ["analytics.view_all", "job.view_all"] } },
};

const numbersRow = (revenueCents: number) => ({
  revenue_cents: revenueCents,
  jobs_done: 142,
  jobs_canceled: 6,
  average_cents: 12972,
  cancel_rate_basis_points: 420,
  business_profit_cents: 987000,
  earnings_cents: null,
});

type Row = Record<string, unknown> & {
  id: string;
  business_id: string;
  status: string;
  start: string;
};

const row = (n: number, more: Partial<Row> = {}): Row => ({
  id: jobId(n),
  business_id: BUSINESS,
  number: 1000 + n,
  status: "done",
  urgent: false,
  job_type: { name: "Car lockout", icon: "car" },
  customer_id: CUSTOMER,
  customer_name: `Customer ${n}`,
  address: `${n} Ross Ave`,
  tech_id: ANN,
  tech_name: "Ann",
  start: "2026-11-20T18:00:00.000Z",
  closed_at: "2026-11-20T19:00:00.000Z",
  amount_cents: 5000,
  payment_method: "cash",
  unpaid_invoice: null,
  quoted_price_cents: null,
  tax_basis_points: null,
  notes: null,
  ...more,
});

const designRows = () => [
  row(1),
  row(2, { status: "canceled", amount_cents: null, payment_method: null }),
  row(3, { start: "2025-11-20T18:00:00.000Z", amount_cents: 7000 }),
];

type Options = {
  rows?: Row[];
  scope?: "business" | "own";
  /** Job count the list's totals claim, by the year of the read's `from`. */
  claimed?: Record<string, number>;
  /** The door refuses (42501), as when a right was removed after the token was issued. */
  refuseDoor?: boolean;
};

/** jobs.search_jobs: $1 business, $3 statuses, $10 from, $11 to, $13 after id, $14 page size. */
function searchAnswer(rows: Row[], params: readonly unknown[], claimed?: number) {
  const matching = rows
    .filter((one) => one.business_id === params[0])
    .filter((one) => !Array.isArray(params[2]) || params[2].includes(one.status))
    .filter((one) => params[9] === null || Date.parse(one.start) >= Date.parse(String(params[9])))
    .filter((one) => params[10] === null || Date.parse(one.start) < Date.parse(String(params[10])));
  const after = params[12] === null ? 0 : matching.findIndex((one) => one.id === params[12]) + 1;
  const items = matching.slice(after, after + Number(params[13]));
  const done = matching.filter((one) => one.status === "done");
  const totals =
    matching.length === 0 && claimed === undefined
      ? []
      : [
          {
            business_id: params[0],
            jobs: claimed ?? matching.length,
            amount_cents: done.reduce((sum, one) => sum + Number(one.amount_cents ?? 0), 0),
            unpaid_cents: 0,
          },
        ];
  return [{ answer: { items, totals } }];
}

function setup(options: Options = {}) {
  const rows = options.rows ?? designRows();
  // How many files were built when the audit door ran, one number per call.
  const builtAtDoor: number[] = [];
  const db = createFakeDb((text, params) => {
    if (text.includes("record_compare_export")) {
      builtAtDoor.push(spreadsheet.built.length);
      if (options.refuseDoor) throw dbRefused("only someone who may export a compare records it");
      return [{ record_compare_export: "0193b6a0-7c00-7000-8000-0000000000f1" }];
    }
    if (text.includes("analytics.month_numbers")) {
      const month = String(params[1]);
      return [
        {
          answer: {
            time_zone: "America/Chicago",
            month,
            scope: options.scope ?? "business",
            current: numbersRow(month === "2026-11" ? 1842000 : 1295000),
            previous: numbersRow(0),
            my_month: null,
          },
        },
      ];
    }
    if (text.includes("business_time_zone")) return [{ time_zone: "America/Chicago" }];
    if (text.includes("jobs.search_jobs(")) {
      const year = String(params[9]).slice(0, 4);
      return searchAnswer(rows, params, options.claimed?.[year]);
    }
    return [{}];
  });
  const spreadsheet = createFakeSpreadsheetWriter();
  // Any statement on the audit schema; refused or read-only requests send none.
  const auditCalls = () => db.calls.filter((c) => /\baudit\./.test(c.text));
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
  });
  const exportCompare = (body: Record<string, unknown>, token = "olive") =>
    app.request("/v1/exports/compare", {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  // Door rows kept: a refused door call keeps none.
  const doorCalls = () => db.calls.filter((c) => c.text.includes("audit.record_compare_export"));
  const exports = () => (options.refuseDoor ? [] : doorCalls());
  return { exportCompare, db, spreadsheet, auditCalls, exports, doorCalls, builtAtDoor };
}

const body = (more: Record<string, unknown> = {}) => ({
  businessId: BUSINESS,
  month: "2026-11",
  with: "2025-11",
  ...more,
});

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("POST /v1/exports/compare", () => {
  it("CE1, CE7, CE8. given an owner and months 2026-11 and 2025-11 with jobs, when the compare export is asked, then the file has Summary and both jobs sheets, the answer counts both months' jobs and one export.run audit row is written", async () => {
    const { exportCompare, spreadsheet, exports } = setup();

    const response = await exportCompare(body());

    expect(response.status).toBe(200);
    const answer = (await response.json()) as CompareExport;
    expect(answer).toMatchObject({ month: "2026-11", with: "2025-11", jobs: 3 });
    expect(answer.totals).toEqual([{ businessId: BUSINESS, jobs: 3, amountCents: 12000 }]);
    expect(spreadsheet.built.at(-1)?.sheets.map((one) => one.name)).toEqual([
      "Summary",
      "Jobs Nov 2026",
      "Jobs Nov 2025",
    ]);
    expect(exports()).toHaveLength(1);
    expect(exports()[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS, 3] });
  });

  it("CE9. given the two months hold more than EXPORT_MAX_JOBS jobs together, when the export is asked, then the answer is 422 export_too_large and no file and no audit row", async () => {
    const { exportCompare, spreadsheet, exports, auditCalls } = setup({
      claimed: { "2026": EXPORT_MAX_JOBS, "2025": 1 },
    });

    const response = await exportCompare(body());

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("export_too_large");
    expect(spreadsheet.built).toHaveLength(0);
    expect(exports()).toHaveLength(0);
    expect(auditCalls()).toHaveLength(0);
  });

  it.each([
    ["month equal to with", body({ with: "2026-11" })],
    ["a month that is not yyyy-mm", body({ month: "2026-1" })],
    ["a with that is not yyyy-mm", body({ with: "Nov 2025" })],
  ])(
    "CE10. given %s, when the export is asked, then the answer is 400 validation_failed",
    async (_, sent) => {
      const { exportCompare, spreadsheet } = setup();

      const response = await exportCompare(sent);

      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
      expect(spreadsheet.built).toHaveLength(0);
    },
  );
});

describe("POST /v1/exports/compare permissions", () => {
  it.each([
    ["a tech", "ann"],
    ["no analytics.view_all", "dina"],
    ["no job.view_all", "nina"],
  ])(
    "CE19. given %s, when they ask exportCompare, then they get 403 permission_denied and no file",
    async (_, token) => {
      const { exportCompare, spreadsheet, exports } = setup();

      const response = await exportCompare(body(), token);

      expect(response.status).toBe(403);
      expect((await errorOf(response)).code).toBe("permission_denied");
      expect(spreadsheet.built).toHaveLength(0);
      expect(exports()).toHaveLength(0);
    },
  );

  it("CE20. given a person without export.run, when they ask exportCompare, then they get 403 permission_denied", async () => {
    const { exportCompare, spreadsheet } = setup();

    const response = await exportCompare(body(), "vera");

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(spreadsheet.built).toHaveLength(0);
  });

  it("CE21. given an owner of business A, when they ask exportCompare for business B, then they get 404 and nothing of B", async () => {
    const theirs = [row(9, { business_id: OTHER_BUSINESS, customer_name: "Their customer" })];
    const { exportCompare, spreadsheet, db } = setup({ rows: [...designRows(), ...theirs] });

    const response = await exportCompare(body({ businessId: OTHER_BUSINESS }));

    const text = await response.text();
    expect(response.status).toBe(404);
    expect((JSON.parse(text) as ApiError).error.code).toBe("not_found");
    expect(text).not.toContain("Their customer");
    expect(spreadsheet.built).toHaveLength(0);
    expect(db.calls.filter((call) => call.params.includes(OTHER_BUSINESS))).toEqual([]);
  });

  it("CE23. given an owner whose analytics.view_all was removed after the token was issued (the month read answers scope own), when they ask exportCompare, then they get 403 and no file", async () => {
    const { exportCompare, spreadsheet, exports } = setup({ scope: "own" });

    const response = await exportCompare(body());

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(spreadsheet.built).toHaveLength(0);
    expect(exports()).toHaveLength(0);
  });
});

// Spec: agent-os/specs/2026-12-19-0230-export-audit-doors (B268)
describe("POST /v1/exports/compare audit door (B268)", () => {
  it("Given two months with 3 and 2 jobs, when the owner exports the compare, then audit.record_compare_export runs as the caller with the business id and 5, once", async () => {
    const rows = [
      row(1),
      row(2),
      row(3, { status: "canceled", amount_cents: null, payment_method: null }),
      row(4, { start: "2025-11-20T18:00:00.000Z" }),
      row(5, { start: "2025-11-21T18:00:00.000Z" }),
    ];
    const { exportCompare, doorCalls } = setup({ rows });

    const response = await exportCompare(body());

    expect(response.status).toBe(200);
    expect(doorCalls()).toHaveLength(1);
    expect(doorCalls()[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS, 5] });
    expect(doorCalls()[0]?.text).toContain("audit.record_compare_export($1, $2)");
  });

  it("Given an export, when it runs, then the audit door is called before the file is built, and audit.record_export is not called", async () => {
    const { exportCompare, builtAtDoor, spreadsheet, auditCalls, doorCalls, db } = setup();

    await exportCompare(body());

    expect(builtAtDoor).toEqual([0]);
    expect(spreadsheet.built).toHaveLength(1);
    expect(auditCalls().map((c) => c.text)).toEqual(doorCalls().map((c) => c.text));
    expect(db.calls.some((c) => c.text.includes("audit.record_export("))).toBe(false);
  });

  it("Given an owner whose export.run was removed after the token was issued, when they export, then 403 permission_denied and no file is built", async () => {
    const { exportCompare, spreadsheet, doorCalls } = setup({ refuseDoor: true });

    const response = await exportCompare(body());

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(doorCalls()).toHaveLength(1);
    expect(spreadsheet.built).toHaveLength(0);
  });

  it("Given both months over EXPORT_MAX_JOBS, when exported, then 422 export_too_large and the door is not called", async () => {
    const { exportCompare, spreadsheet, doorCalls, auditCalls } = setup({
      claimed: { "2026": EXPORT_MAX_JOBS, "2025": 1 },
    });

    const response = await exportCompare(body());

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("export_too_large");
    expect(doorCalls()).toHaveLength(0);
    expect(auditCalls()).toHaveLength(0);
    expect(spreadsheet.built).toHaveLength(0);
  });

  it("Given an export, when it is answered, then the file, its sheets and the answer are the same as before (B239 tests unchanged)", async () => {
    const { exportCompare, spreadsheet, doorCalls } = setup();

    const response = await exportCompare(body());

    const answer = (await response.json()) as CompareExport;
    expect(doorCalls()).toHaveLength(1);
    expect(answer).toMatchObject({ month: "2026-11", with: "2025-11", jobs: 3 });
    expect(answer.totals).toEqual([{ businessId: BUSINESS, jobs: 3, amountCents: 12000 }]);
    expect(spreadsheet.built.at(-1)?.sheets.map((one) => one.name)).toEqual([
      "Summary",
      "Jobs Nov 2026",
      "Jobs Nov 2025",
    ]);
  });
});

describe("POST /v1/exports/compare audit door permissions (B268)", () => {
  it("Given a user of business A, when they export a compare with businessId of business B, then 404 not_found and no audit row", async () => {
    const { exportCompare, doorCalls, auditCalls } = setup();

    const response = await exportCompare(body({ businessId: OTHER_BUSINESS }));

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(doorCalls()).toHaveLength(0);
    expect(auditCalls()).toHaveLength(0);
  });

  it("Given a person with analytics.view_all removed live, when they export a compare, then 403 permission_denied and no audit row", async () => {
    // The month read still answers business scope; the door checks the three rights live.
    const { exportCompare, spreadsheet, doorCalls, exports } = setup({ refuseDoor: true });

    const response = await exportCompare(body());

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(doorCalls()).toHaveLength(1);
    expect(exports()).toHaveLength(0);
    expect(spreadsheet.built).toHaveLength(0);
  });
});

// B235 acceptance, API side: GET /v1/insights/tech-pay and POST /v1/exports/tech-pay through the
// app, with fakes. The numbers, their order, the month and the live permission are decided by the
// database (supabase/tests/tech_pay.sql); here a small fake database plays them.
// Spec: agent-os/specs/2026-12-18-1931-web-reports-tech-pay
//
// Doors the builder must match:
// - one statement holding `analytics.tech_pay_of($1, $2)`, $1 = businessId, $2 = month or null,
//   answering [{ answer }] with answer { outcome: "not_found" } (not a member, live: 404) or
//   { outcome: "ok", time_zone, month, techs: [{ tech_id, name, jobs_done, revenue_cents,
//   parts_paid_back_cents, share_cents }], total: { jobs_done, revenue_cents,
//   parts_paid_back_cents, share_cents } }. The database raises 42501 when the caller lost
//   analytics.view_all since the token: 403 permission_denied (not 404).
// - export: one sheet "Tech pay" [Technician, Jobs, Revenue, Parts paid back, Tech share], the
//   lines in the answer's order, then a Total row. Money cells are dollars as numbers with the
//   "#,##0.00" format. Before the file is built, one statement holding
//   `audit.record_tech_pay_export($1, $2)`, $1 = businessId, $2 = the tech count: the database
//   keeps the audit row and raises 42501 when export.run was removed since the token (403).
import type { ApiError, TechPay, TechPayExport } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeSpreadsheetWriter } from "../../../../integrations/spreadsheet";
import { createFakeDb, dbRefused } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const DAN = "0193b6a0-7c00-7000-8000-0000000000a3";
const EVE = "0193b6a0-7c00-7000-8000-0000000000a7";
const GONE = "0193b6a0-7c00-7000-8000-0000000000a9";
const DINA = "0193b6a0-7c00-7000-8000-0000000000d0";
const VERA = "0193b6a0-7c00-7000-8000-0000000000d1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const MONEY_FORMAT = "#,##0.00";

const callers: Record<string, Caller> = {
  olive: {
    userId: OLIVE,
    businesses: { [BUSINESS]: ["analytics.view_all", "export.run", "job.view_all"] },
  },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept", "job.update_status"] } },
  // export.run without analytics.view_all.
  dina: { userId: DINA, businesses: { [BUSINESS]: ["export.run", "job.view_all"] } },
  // analytics.view_all without export.run.
  vera: { userId: VERA, businesses: { [BUSINESS]: ["analytics.view_all", "job.view_all"] } },
};

const line = (
  techId: string,
  name: string | null,
  jobsDone: number,
  revenueCents: number,
  partsPaidBackCents: number,
  shareCents: number,
) => ({
  tech_id: techId,
  name,
  jobs_done: jobsDone,
  revenue_cents: revenueCents,
  parts_paid_back_cents: partsPaidBackCents,
  share_cents: shareCents,
});

/** October: Dan (two done jobs, one corrected), Ann ($200, $40 parts, 35%), a removed person, Eve (a loss). */
const octoberAnswer = {
  outcome: "ok",
  time_zone: "America/New_York",
  month: "2026-10",
  techs: [
    line(DAN, "Dan", 2, 35000, 0, 12250),
    line(ANN, "Ann", 1, 20000, 4000, 5600),
    line(GONE, null, 1, 2000, 0, 700),
    line(EVE, "Eve", 1, 4000, 5000, -350),
  ],
  total: { jobs_done: 5, revenue_cents: 61000, parts_paid_back_cents: 9000, share_cents: 18200 },
};

const emptyAnswer = {
  outcome: "ok",
  time_zone: "America/New_York",
  month: "2026-06",
  techs: [],
  total: { jobs_done: 0, revenue_cents: 0, parts_paid_back_cents: 0, share_cents: 0 },
};

type Options = { answer?: unknown; refuse?: boolean; refuseExport?: boolean };

function setup(options: Options = {}) {
  const db = createFakeDb((text) => {
    if (text.includes("tech_pay_of")) {
      if (options.refuse) throw dbRefused("only someone who sees every analytics reads tech pay");
      return [{ answer: options.answer ?? octoberAnswer }];
    }
    if (text.includes("record_tech_pay_export") && options.refuseExport) {
      throw dbRefused("only someone who may export records a tech pay export");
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
  const auth = (token: string | null): Record<string, string> =>
    token ? { authorization: `Bearer ${token}` } : {};
  const getTechPay = (query: string, token: string | null = "olive") =>
    app.request(`/v1/insights/tech-pay?${query}`, { headers: auth(token) });
  const exportTechPay = (body: Record<string, unknown>, token: string | null = "olive") =>
    app.request("/v1/exports/tech-pay", {
      method: "POST",
      headers: { ...auth(token), "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const sheet = () => {
    const found = spreadsheet.built.at(-1)?.sheets.find((s) => s.name === "Tech pay");
    if (!found) throw new Error("no Tech pay sheet was built");
    return found;
  };
  const cell = (row: number, column: string) =>
    sheet().rows[row]?.[sheet().columns.indexOf(column)];
  const techPayCalls = () => db.calls.filter((c) => c.text.includes("analytics.tech_pay_of"));
  const exportRecords = () =>
    db.calls.filter((c) => c.text.includes("audit.record_tech_pay_export"));
  return {
    db,
    spreadsheet,
    auditCalls,
    getTechPay,
    exportTechPay,
    sheet,
    cell,
    techPayCalls,
    exportRecords,
  };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("GET /v1/insights/tech-pay numbers", () => {
  it("Given a done job of $200 with $40 parts paid by the tech at 35% closed this month, when tech pay is asked, then the tech's line reads jobsDone 1, revenueCents 20000, partsPaidBackCents 4000, shareCents 5600", async () => {
    const { getTechPay, db } = setup();

    const response = await getTechPay(`businessId=${BUSINESS}&month=2026-10`);

    expect(response.status).toBe(200);
    const body = (await response.json()) as TechPay;
    expect(body.techs.find((one) => one.techId === ANN)).toEqual({
      techId: ANN,
      name: "Ann",
      jobsDone: 1,
      revenueCents: 20000,
      partsPaidBackCents: 4000,
      shareCents: 5600,
    });
    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS, "2026-10"] });
    expect(db.calls[0]?.text).toContain("analytics.tech_pay_of($1, $2)");
  });

  it("Given a tech with two done jobs and one canceled job in the month, when tech pay is asked, then their line counts the two done jobs only, and a tech with only canceled jobs has no line", async () => {
    const { getTechPay } = setup();

    const response = await getTechPay(`businessId=${BUSINESS}&month=2026-10`);

    const body = (await response.json()) as TechPay;
    expect(body.techs.find((one) => one.techId === DAN)?.jobsDone).toBe(2);
    expect(body.techs).toHaveLength(4);
  });

  it("Given a done job of $40 with $50 parts paid by the tech at 35%, when tech pay is asked, then the tech's shareCents is -350 (the loss shared by the percent, F4)", async () => {
    const { getTechPay } = setup();

    const response = await getTechPay(`businessId=${BUSINESS}&month=2026-10`);

    expect(response.status).toBe(200);
    const body = (await response.json()) as TechPay;
    expect(body.techs.find((one) => one.techId === EVE)).toMatchObject({
      partsPaidBackCents: 5000,
      shareCents: -350,
    });
  });

  it("Given an owner correction changed a done job's amount, when tech pay is asked, then the line uses the corrected share", async () => {
    const { getTechPay } = setup();

    const response = await getTechPay(`businessId=${BUSINESS}&month=2026-10`);

    const body = (await response.json()) as TechPay;
    expect(body.techs[0]).toMatchObject({ techId: DAN, revenueCents: 35000, shareCents: 12250 });
  });

  it("Given three techs, when tech pay is asked, then lines are ordered share most first, then name, then tech id, and total holds the sums of the lines", async () => {
    const { getTechPay } = setup();

    const response = await getTechPay(`businessId=${BUSINESS}&month=2026-10`);

    const body = (await response.json()) as TechPay;
    expect(body.techs.map((one) => one.techId)).toEqual([DAN, ANN, GONE, EVE]);
    expect(body.total).toEqual({
      jobsDone: 5,
      revenueCents: 61000,
      partsPaidBackCents: 9000,
      shareCents: 18200,
    });
  });

  it("Given no month, when tech pay is asked, then the answer is the business's current month with its time zone", async () => {
    const { getTechPay, db } = setup({ answer: { ...octoberAnswer, month: "2026-12" } });

    const response = await getTechPay(`businessId=${BUSINESS}`);

    expect(response.status).toBe(200);
    const body = (await response.json()) as TechPay;
    expect(body.month).toBe("2026-12");
    expect(body.timeZone).toBe("America/New_York");
    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS, null] });
  });

  it("Given a tech who was turned off, when tech pay of a month they worked is asked, then their line still shows, with name null when none is known", async () => {
    const { getTechPay } = setup();

    const response = await getTechPay(`businessId=${BUSINESS}&month=2026-10`);

    const body = (await response.json()) as TechPay;
    expect(body.techs.find((one) => one.techId === GONE)).toMatchObject({
      name: null,
      jobsDone: 1,
    });
  });

  it("Given a month with no done job, when tech pay is asked, then techs is empty and total is all 0", async () => {
    const { getTechPay } = setup({ answer: emptyAnswer });

    const response = await getTechPay(`businessId=${BUSINESS}&month=2026-06`);

    expect(response.status).toBe(200);
    const body = (await response.json()) as TechPay;
    expect(body.techs).toEqual([]);
    expect(body.total).toEqual({
      jobsDone: 0,
      revenueCents: 0,
      partsPaidBackCents: 0,
      shareCents: 0,
    });
  });

  it("Given a month that is not yyyy-mm, when tech pay is asked, then 400 validation_failed and the database is not asked", async () => {
    const { getTechPay, db } = setup();

    const response = await getTechPay(`businessId=${BUSINESS}&month=2026-13`);

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(db.calls).toHaveLength(0);
  });
});

describe("POST /v1/exports/tech-pay", () => {
  it('Given a month with tech lines, when the export is asked, then the file has one sheet "Tech pay" with columns Technician, Jobs, Revenue, Parts paid back, Tech share, the same lines in the same order as getTechPay, and a last Total row equal to its total', async () => {
    const { exportTechPay, spreadsheet, sheet, cell, db } = setup();

    const response = await exportTechPay({ businessId: BUSINESS, month: "2026-10" });

    expect(response.status).toBe(200);
    expect(spreadsheet.built.at(-1)?.sheets.map((s) => s.name)).toEqual(["Tech pay"]);
    expect(sheet().columns).toEqual([
      "Technician",
      "Jobs",
      "Revenue",
      "Parts paid back",
      "Tech share",
    ]);
    expect(sheet().rows).toHaveLength(5);
    expect([0, 1, 3].map((row) => cell(row, "Technician"))).toEqual(["Dan", "Ann", "Eve"]);
    expect(sheet().rows[1]).toEqual(["Ann", 1, 200, 40, 56]);
    expect(sheet().rows[3]).toEqual(["Eve", 1, 40, 50, -3.5]);
    expect(sheet().rows[4]).toEqual(["Total", 5, 610, 90, 182]);
    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS, "2026-10"] });
    expect(db.calls[0]?.text).toContain("analytics.tech_pay_of($1, $2)");
  });

  it('Given a tech line with a null name (a removed person, B283), when the export is asked, then its Technician cell reads "Removed person" and its numbers stay the same', async () => {
    const { exportTechPay, sheet } = setup();

    const response = await exportTechPay({ businessId: BUSINESS, month: "2026-10" });

    expect(response.status).toBe(200);
    expect(sheet().rows[2]).toEqual(["Removed person", 1, 20, 0, 7]);
  });

  it("Given an export, when it is answered, then techs and total equal getTechPay for the same month, money cells are dollars with the money format, and one export.run audit row is written with the tech count and no names or amounts", async () => {
    const { exportTechPay, getTechPay, sheet, auditCalls, exportRecords } = setup();

    const exported = (await (
      await exportTechPay({ businessId: BUSINESS, month: "2026-10" })
    ).json()) as TechPayExport;
    const viewed = (await (
      await getTechPay(`businessId=${BUSINESS}&month=2026-10`)
    ).json()) as TechPay;

    expect(exported.month).toBe("2026-10");
    expect(exported.techs).toBe(viewed.techs.length);
    expect(exported.total).toEqual(viewed.total);
    expect(exported.mimeType).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    expect(exported.fileBase64.length).toBeGreaterThan(0);
    expect(sheet().formats).toMatchObject({
      Revenue: MONEY_FORMAT,
      "Parts paid back": MONEY_FORMAT,
      "Tech share": MONEY_FORMAT,
    });
    // The database door keeps the audit row (on analytics.monthly_stats, only the count).
    expect(exportRecords()).toHaveLength(1);
    expect(exportRecords()[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS, 4] });
    expect(exportRecords()[0]?.text).toContain("audit.record_tech_pay_export($1, $2)");
    expect(auditCalls().map((c) => c.text)).toEqual(exportRecords().map((c) => c.text));
  });

  it("Given an export with no month, when it is asked, then 400 validation_failed and no file", async () => {
    const { exportTechPay, spreadsheet, auditCalls, exportRecords } = setup();

    const response = await exportTechPay({ businessId: BUSINESS });

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(spreadsheet.built).toHaveLength(0);
    expect(auditCalls()).toEqual([]);
    expect(exportRecords()).toHaveLength(0);
  });
});

describe("tech pay permissions", () => {
  it("Given a tech (no analytics.view_all), when they ask getTechPay, then they get 403 permission_denied", async () => {
    const { getTechPay, db } = setup();

    const response = await getTechPay(`businessId=${BUSINESS}&month=2026-10`, "ann");

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(db.calls).toHaveLength(0);
  });

  it("Given an owner of business A, when they ask getTechPay or exportTechPay for business B, then they get 404 and nothing of B", async () => {
    const { getTechPay, exportTechPay, db, spreadsheet, auditCalls, exportRecords } = setup();

    const read = await getTechPay(`businessId=${OTHER_BUSINESS}&month=2026-10`);
    const exported = await exportTechPay({ businessId: OTHER_BUSINESS, month: "2026-10" });
    const own = await getTechPay(`businessId=${BUSINESS}&month=2026-10`);

    expect(read.status).toBe(404);
    expect((await errorOf(read)).code).toBe("not_found");
    expect(exported.status).toBe(404);
    expect((await errorOf(exported)).code).toBe("not_found");
    // Only their own business reached the database.
    expect(own.status).toBe(200);
    expect(db.calls.map((c) => c.params[0])).toEqual([BUSINESS]);
    expect(spreadsheet.built).toHaveLength(0);
    expect(auditCalls()).toEqual([]);
    expect(exportRecords()).toHaveLength(0);
  });

  it("Given an owner removed from the business after the token was issued (the database answers not_found), when they ask either route, then they get 404 and no file", async () => {
    const { getTechPay, exportTechPay, spreadsheet, auditCalls, techPayCalls, exportRecords } =
      setup({
        answer: { outcome: "not_found" },
      });

    const read = await getTechPay(`businessId=${BUSINESS}&month=2026-10`);
    const exported = await exportTechPay({ businessId: BUSINESS, month: "2026-10" });

    expect(read.status).toBe(404);
    expect(exported.status).toBe(404);
    expect(techPayCalls()).toHaveLength(2);
    expect(spreadsheet.built).toHaveLength(0);
    expect(auditCalls()).toEqual([]);
    expect(exportRecords()).toHaveLength(0);
  });

  it("Given an owner whose analytics.view_all was removed after the token was issued, when they ask either route, then they get 403 permission_denied (checked live in the database)", async () => {
    const { getTechPay, exportTechPay, spreadsheet, auditCalls, techPayCalls, exportRecords } =
      setup({
        refuse: true,
      });

    const read = await getTechPay(`businessId=${BUSINESS}&month=2026-10`);
    const exported = await exportTechPay({ businessId: BUSINESS, month: "2026-10" });

    expect(read.status).toBe(403);
    const readText = await read.text();
    expect(JSON.parse(readText).error.code).toBe("permission_denied");
    expect(readText).not.toMatch(/sees every analytics/);
    expect(exported.status).toBe(403);
    expect((await errorOf(exported)).code).toBe("permission_denied");
    expect(techPayCalls()).toHaveLength(2);
    expect(spreadsheet.built).toHaveLength(0);
    expect(auditCalls()).toEqual([]);
    expect(exportRecords()).toHaveLength(0);
  });

  it("Given an owner whose export.run was removed after the token was issued, when they ask exportTechPay, then they get 403 permission_denied and no file (checked live in the database before the file is built)", async () => {
    const { exportTechPay, getTechPay, spreadsheet, exportRecords } = setup({ refuseExport: true });

    const exported = await exportTechPay({ businessId: BUSINESS, month: "2026-10" });
    const read = await getTechPay(`businessId=${BUSINESS}&month=2026-10`);

    expect(exported.status).toBe(403);
    const text = await exported.text();
    expect(JSON.parse(text).error.code).toBe("permission_denied");
    expect(text).not.toMatch(/may export/);
    expect(exportRecords()).toHaveLength(1);
    expect(spreadsheet.built).toHaveLength(0);
    expect(read.status).toBe(200);
  });

  it("Given a person with export.run but not analytics.view_all, when they ask exportTechPay, then they get 403 and no file", async () => {
    const { exportTechPay, spreadsheet, auditCalls, db, exportRecords } = setup();

    const response = await exportTechPay({ businessId: BUSINESS, month: "2026-10" }, "dina");

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(db.calls).toHaveLength(0);
    expect(spreadsheet.built).toHaveLength(0);
    expect(auditCalls()).toEqual([]);
    expect(exportRecords()).toHaveLength(0);
  });

  it("Given a person with analytics.view_all but not export.run, when they ask exportTechPay, then they get 403 and no file, while getTechPay answers", async () => {
    const { exportTechPay, getTechPay, spreadsheet } = setup();

    const exported = await exportTechPay({ businessId: BUSINESS, month: "2026-10" }, "vera");
    const read = await getTechPay(`businessId=${BUSINESS}&month=2026-10`, "vera");

    expect(exported.status).toBe(403);
    expect((await errorOf(exported)).code).toBe("permission_denied");
    expect(spreadsheet.built).toHaveLength(0);
    expect(read.status).toBe(200);
  });

  it("Given business A and B with done jobs, when A's tech pay is asked, then the database is asked for A only", async () => {
    const { getTechPay, exportTechPay, techPayCalls } = setup();

    await getTechPay(`businessId=${BUSINESS}&month=2026-10`);
    await exportTechPay({ businessId: BUSINESS, month: "2026-10" });

    expect(techPayCalls().map((c) => c.params[0])).toEqual([BUSINESS, BUSINESS]);
  });
});

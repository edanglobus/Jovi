// B194 acceptance, API side: GET /v1/settle-ups and GET /v1/settle-ups/{settlementId} through the
// app, with a small fake database. Who sees which settlement, the job fields and the paging
// window are decided by the database (analytics.settle_ups, analytics.settle_up); the fake plays
// those rules by the calling user.
// Spec: agent-os/specs/2026-12-19-0130-phone-settle-ups
//
// Doors the builder must match (each one statement, as the caller):
// - list: `analytics.settle_ups($1, $2, $3, $4, $5)`: $1 businessId, $2 techId or null, $3 cursor
//   time or null, $4 cursor id or null, $5 rows wanted = limit + 1 (the API cuts the extra row and
//   makes `nextCursor` from the last shown row with platform/cursor). Answers [{ answer }] with
//   { outcome: "not_found" } (not a member now, or another tech's techId without view_all) or
//   { outcome: "ok", time_zone, techs: [{ tech_id, name }], items: [{ id, business_id, tech_id,
//   amount_cents, entry_count, closed_at, closed_by, tech_name, jobs, first_move_at }] } newest
//   first by (closed_at, id)
// - one: `analytics.settle_up($1, $2)`: $1 businessId, $2 settlementId. Answers [{ answer }] with
//   { outcome: "not_found" } or { outcome: "ok", time_zone, closed_by_name, settle_up: <item as
//   above>, jobs: [{ job_id, number, job_type, closed_at, payment_method, amount_cents, status,
//   parts_paid_cents, tech_share_cents }] } one row per job (moves already merged, close values
//   after any correction), closed newest first. The API sums `totals` from these rows
//   (jobsClosed counts every job row: only done jobs carry moves). The door may hold customer fields; the API never passes them
import type { ApiError, SettleUpDetail, SettleUpsPage } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeSpreadsheetWriter } from "../../../../integrations/spreadsheet";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const uuid = (n: number) => `0193b6a0-7c00-7000-8000-${String(n).padStart(12, "0")}`;
const AVI = uuid(0xa0);
const DANI = uuid(0xa1);
const MIKE = uuid(0xa2);
const DINA = uuid(0xa3);
const OTTO = uuid(0xa4);
const GONE = uuid(0xa5);
const BUSINESS = uuid(0x0a);
const OTHER_BUSINESS = uuid(0x0b);
const JOB_CASH = uuid(0xc1);
const JOB_CARD = uuid(0xc2);
const ZONE = "America/New_York";

const ownerActions = ["balance.view_all", "balance.view_own", "settlement.manage"] as const;
const callers: Record<string, Caller> = {
  avi: { userId: AVI, businesses: { [BUSINESS]: [...ownerActions] } },
  dani: { userId: DANI, businesses: { [BUSINESS]: ["job.accept", "balance.view_own"] } },
  // Matrix: a dispatcher has no balance.view_own.
  dina: { userId: DINA, businesses: { [BUSINESS]: ["job.create", "job.assign", "job.view_all"] } },
  // The token still says owner; the database no longer does (right removed live).
  otto: { userId: OTTO, businesses: { [BUSINESS]: [...ownerActions] } },
};
// Who holds balance.view_all right now, as the database sees it.
const liveViewAll = new Set([AVI]);
const names: Record<string, string | null> = {
  [AVI]: "Avi",
  [DANI]: "Dani",
  [MIKE]: "Mike",
  [GONE]: null,
};

interface Row {
  id: string;
  business_id: string;
  tech_id: string;
  amount_cents: number;
  entry_count: number;
  closed_at: string;
  closed_by: string | null;
  tech_name: string | null;
  jobs: number;
  first_move_at: string;
}

const settlement = (
  n: number,
  techId: string,
  closedAt: string,
  parts: Partial<Row> = {},
): Row => ({
  id: uuid(0xd00 + n),
  business_id: BUSINESS,
  tech_id: techId,
  amount_cents: -1000,
  entry_count: 1,
  closed_at: closedAt,
  closed_by: AVI,
  tech_name: names[techId] ?? null,
  jobs: 1,
  first_move_at: "2026-12-01T15:00:00+00:00",
  ...parts,
});

const danisDec12 = settlement(1, DANI, "2026-12-12T20:00:00+00:00");
const miksDec12Later = settlement(2, MIKE, "2026-12-12T22:00:00+00:00");
const danisDec5 = settlement(3, DANI, "2026-12-05T20:00:00+00:00");
const bobsElsewhere: Row = {
  ...settlement(9, DANI, "2026-12-01T20:00:00+00:00"),
  business_id: OTHER_BUSINESS,
};

const job = (parts: Record<string, unknown> = {}) => ({
  job_id: JOB_CASH,
  number: 1043,
  job_type: "Water heater repair",
  closed_at: "2026-12-12T15:00:00+00:00",
  payment_method: "cash",
  amount_cents: 42000,
  status: "done",
  parts_paid_cents: 15000,
  tech_share_cents: 40000,
  // The door may hold these; the answer must not.
  customer_name: "Carla Ruiz",
  customer_phone: "+15125550142",
  address: "2100 Ross Ave",
  ...parts,
});
const cashJob = job();
const cardJob = job({
  job_id: JOB_CARD,
  number: 1042,
  job_type: "Rekey",
  closed_at: "2026-12-10T15:00:00+00:00",
  payment_method: "card",
  amount_cents: 18000,
  parts_paid_cents: 9000,
  tech_share_cents: 27900,
});

interface Options {
  rows?: Row[];
  jobs?: ReturnType<typeof job>[];
  closedByName?: string | null;
}

type Params = readonly unknown[];

/** What the database does for the list door, by the calling user. */
function readList(rows: Row[], userId: string, params: Params) {
  const [businessId, techId, cursorAt, cursorId, wanted] = params as [
    string,
    string | null,
    string | null,
    string | null,
    number,
  ];
  const all = liveViewAll.has(userId);
  if (businessId !== BUSINESS || (techId !== null && !all && techId !== userId)) {
    return { outcome: "not_found" };
  }
  const visible = rows.filter((r) => r.business_id === businessId && (all || r.tech_id === userId));
  const after = (r: Row) =>
    cursorAt === null ||
    Date.parse(r.closed_at) < Date.parse(cursorAt) ||
    (Date.parse(r.closed_at) === Date.parse(cursorAt) && r.id < (cursorId ?? ""));
  const items = visible
    .filter((r) => techId === null || r.tech_id === techId)
    .sort(newestFirst)
    .filter(after)
    .slice(0, wanted);
  const techs = [...new Set(visible.map((r) => r.tech_id))]
    .map((id) => ({ tech_id: id, name: names[id] ?? null }))
    .sort((a, b) => (a.name ?? "~").localeCompare(b.name ?? "~"));
  return { outcome: "ok", time_zone: ZONE, techs, items };
}

const newestFirst = (a: Row, b: Row) =>
  a.closed_at === b.closed_at ? (a.id < b.id ? 1 : -1) : a.closed_at < b.closed_at ? 1 : -1;

function setup(options: Options = {}) {
  const rows = options.rows ?? [danisDec12, miksDec12Later, danisDec5];
  const jobs = options.jobs ?? [cashJob, cardJob];
  const db = createFakeDb((text, params) => {
    const userId = db.calls.at(-1)?.userId ?? "";
    if (text.includes("analytics.settle_ups(")) return [{ answer: readList(rows, userId, params) }];
    if (text.includes("analytics.settle_up(")) {
      const mine = rows.filter(
        (r) => r.business_id === params[0] && (liveViewAll.has(userId) || r.tech_id === userId),
      );
      const found = mine.find((r) => r.id === params[1]);
      if (!found) return [{ answer: { outcome: "not_found" } }];
      const closedByName = options.closedByName === undefined ? "Avi" : options.closedByName;
      const answer = {
        outcome: "ok",
        time_zone: ZONE,
        closed_by_name: closedByName,
        settle_up: found,
        jobs,
      };
      return [{ answer }];
    }
    return [{}];
  });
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
    spreadsheet: createFakeSpreadsheetWriter(),
  });
  const get = (path: string, token: string | null = "avi") =>
    app.request(path, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  const list = (query = "", { businessId = BUSINESS, token = "avi" as string | null } = {}) =>
    get(`/v1/settle-ups?businessId=${businessId}${query}`, token);
  const open = (
    settlementId: string,
    { businessId = BUSINESS, token = "avi" as string | null } = {},
  ) => get(`/v1/settle-ups/${settlementId}?businessId=${businessId}`, token);
  return { db, auditCalls, list, open };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;
const pageOf = async (response: Response) => (await response.json()) as SettleUpsPage;
const detailOf = async (response: Response) => (await response.json()) as SettleUpDetail;

describe("GET /v1/settle-ups", () => {
  it("Given settlements of Dani (Dec 12) and Mike (Dec 12, later) and Dani (Dec 5), when the owner lists settle-ups, then they come newest first: Mike Dec 12, Dani Dec 12, Dani Dec 5", async () => {
    const { list, db } = setup({ rows: [danisDec5, danisDec12, miksDec12Later] });

    const response = await list();

    expect(response.status).toBe(200);
    const body = await pageOf(response);
    expect(body.items.map((i) => i.id)).toEqual([miksDec12Later.id, danisDec12.id, danisDec5.id]);
    expect(body.items.map((i) => i.techName)).toEqual(["Mike", "Dani", "Dani"]);
    expect(body.timeZone).toBe(ZONE);
    expect(db.calls[0]?.text).toContain("analytics.settle_ups($1, $2, $3, $4, $5)");
    expect(db.calls[0]?.params.slice(0, 4)).toEqual([BUSINESS, null, null, null]);
  });

  it("Given a settlement of 3 moves over 2 jobs, when listed, then its `jobs` is 2 and `entryCount` 3", async () => {
    const { list } = setup({ rows: [{ ...danisDec12, jobs: 2, entry_count: 3 }] });

    const response = await list();

    const [item] = (await pageOf(response)).items;
    expect(item?.jobs).toBe(2);
    expect(item?.entryCount).toBe(3);
  });

  it("Given a settlement whose oldest settled move was written Dec 7, when listed, then its `firstMoveAt` is that move's time", async () => {
    const { list } = setup({
      rows: [{ ...danisDec12, first_move_at: "2026-12-07T15:30:00.000000+00:00" }],
    });

    const response = await list();

    const [item] = (await pageOf(response)).items;
    expect(item?.firstMoveAt).toBe("2026-12-07T15:30:00.000Z");
  });

  it("Given settlements of Dani and Mike, when the owner lists with `techId` Dani, then only Dani's come back and `techs` still has Dani and Mike", async () => {
    const { list, db } = setup();

    const response = await list(`&techId=${DANI}`);

    const body = await pageOf(response);
    expect(body.items.map((i) => i.techId)).toEqual([DANI, DANI]);
    expect(body.techs).toEqual([
      { techId: DANI, name: "Dani" },
      { techId: MIKE, name: "Mike" },
    ]);
    expect(db.calls[0]?.params[1]).toBe(DANI);
  });

  it("Given 30 settlements, when listed with limit 25, then 25 come with a `nextCursor`, and the cursor gives the other 5 with `nextCursor` null", async () => {
    const thirty = Array.from({ length: 30 }, (_, i) =>
      settlement(i + 1, DANI, `2026-11-${String(i + 1).padStart(2, "0")}T20:00:00+00:00`),
    );
    const { list } = setup({ rows: thirty });

    const first = await pageOf(await list("&limit=25"));
    const second = await pageOf(await list(`&limit=25&cursor=${first.nextCursor}`));

    expect(first.items).toHaveLength(25);
    expect(first.nextCursor).toEqual(expect.any(String));
    expect(second.items).toHaveLength(5);
    expect(second.nextCursor).toBeNull();
    const ids = [...first.items, ...second.items].map((i) => i.id);
    expect(new Set(ids).size).toBe(30);
  });

  it("Given a tech who was deleted, when listed, then their settlements have `techName` null", async () => {
    const { list } = setup({ rows: [settlement(4, GONE, "2026-12-12T20:00:00+00:00")] });

    const response = await list();

    const body = await pageOf(response);
    expect(body.items[0]?.techName).toBeNull();
    expect(body.techs).toEqual([{ techId: GONE, name: null }]);
  });

  it("Given no settlement, when listed, then `items` and `techs` are empty", async () => {
    const { list } = setup({ rows: [] });

    const response = await list();

    expect(response.status).toBe(200);
    const body = await pageOf(response);
    expect(body.items).toEqual([]);
    expect(body.techs).toEqual([]);
    expect(body.nextCursor).toBeNull();
  });
});

describe("GET /v1/settle-ups/{settlementId}", () => {
  it("Given a settlement over a $420.00 cash job and a $180.00 card job, when the owner opens it, then `jobs` has both, newest closed first, with number, job type, closed date, payment method and amount", async () => {
    const { open, db } = setup({ jobs: [cashJob, cardJob] });

    const response = await open(danisDec12.id);

    expect(response.status).toBe(200);
    const body = await detailOf(response);
    expect(body.jobs).toEqual([
      {
        jobId: JOB_CASH,
        number: 1043,
        jobType: "Water heater repair",
        closedAt: "2026-12-12T15:00:00.000Z",
        paymentMethod: "cash",
        amountCents: 42000,
      },
      {
        jobId: JOB_CARD,
        number: 1042,
        jobType: "Rekey",
        closedAt: "2026-12-10T15:00:00.000Z",
        paymentMethod: "card",
        amountCents: 18000,
      },
    ]);
    expect(body.timeZone).toBe(ZONE);
    expect(db.calls[0]?.text).toContain("analytics.settle_up($1, $2)");
    expect(db.calls[0]?.params).toEqual([BUSINESS, danisDec12.id]);
  });

  it("Given those jobs with $240.00 of parts the tech paid and tech shares of $400.00 and $279.00, when opened, then `totals` is 2 jobs closed, collected 60000, parts paid back 24000, tech share 67900", async () => {
    const { open } = setup();

    const response = await open(danisDec12.id);

    expect((await detailOf(response)).totals).toEqual({
      jobsClosed: 2,
      collectedCents: 60000,
      taxCents: 0,
      partsPaidBackCents: 24000,
      techShareCents: 67900,
    });
  });

  it("Given a settlement over three jobs, when opened, then `totals.jobsClosed` is 3, the same as the list's `jobs`", async () => {
    const third = job({ job_id: uuid(0xc3), number: 1041 });
    const { open } = setup({
      jobs: [cashJob, cardJob, third],
      rows: [{ ...danisDec12, jobs: 3 }],
    });

    const body = await detailOf(await open(danisDec12.id));

    expect(body.totals.jobsClosed).toBe(3);
    expect(body.totals.jobsClosed).toBe(body.settleUp.jobs);
  });

  it("Given a settlement that settled a job move and a later correction move of the same job, when opened, then the job shows once with its corrected amount", async () => {
    const corrected = job({ amount_cents: 40000, tech_share_cents: 38000 });
    const { open } = setup({
      jobs: [corrected],
      rows: [{ ...danisDec12, entry_count: 2, jobs: 1 }],
    });

    const response = await open(danisDec12.id);

    const body = await detailOf(response);
    expect(body.jobs).toHaveLength(1);
    expect(body.jobs[0]?.amountCents).toBe(40000);
    expect(body.settleUp.entryCount).toBe(2);
    expect(body.settleUp.jobs).toBe(1);
    expect(body.totals.collectedCents).toBe(40000);
  });

  it("Given a settlement closed by the owner Avi, when opened, then `closedByName` is Avi and `settleUp.amountCents` equals the settlement's amount", async () => {
    const { open } = setup({ rows: [{ ...danisDec12, amount_cents: -41650 }] });

    const response = await open(danisDec12.id);

    const body = await detailOf(response);
    expect(body.closedByName).toBe("Avi");
    expect(body.settleUp.amountCents).toBe(-41650);
    expect(body.settleUp.techName).toBe("Dani");
  });

  it("Given any settle-up, when opened, then the answer has no customer name, phone or address", async () => {
    const { open } = setup();

    const response = await open(danisDec12.id);

    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).not.toContain("Carla");
    expect(text).not.toContain("5125550142");
    expect(text).not.toContain("Ross Ave");
    expect(text).not.toMatch(/customer|phone|address/i);
  });

  it("Given a settle-up opened, when it is read, then no ledger, settlement, job or audit row is written", async () => {
    const { open, list, db, auditCalls } = setup();

    const opened = await open(danisDec12.id);
    const listed = await list();

    expect([opened.status, listed.status]).toEqual([200, 200]);
    const writes = db.calls.filter((c) => /\b(insert|update|delete)\b/i.test(c.text));
    expect(writes).toEqual([]);
    expect(db.calls.every((c) => c.text.includes("analytics.settle_up"))).toBe(true);
    expect(auditCalls()).toEqual([]);
  });
});

describe("settle-ups errors", () => {
  it("Given a `businessId` that is not a uuid, when settle-ups are listed, then 400 `validation_failed` with path `businessId`", async () => {
    const { list, db } = setup();

    const response = await list("", { businessId: "nope" });

    expect(response.status).toBe(400);
    const error = await errorOf(response);
    expect(error.code).toBe("validation_failed");
    expect(error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "businessId" })]),
    );
    expect(db.calls).toHaveLength(0);
  });

  it("Given a broken cursor, when settle-ups are listed, then 400 `validation_failed`", async () => {
    const { list, db } = setup();

    const response = await list("&cursor=x");

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(db.calls).toHaveLength(0);
  });

  it("Given a `settlementId` that is not a uuid, when one settle-up is opened, then 400 `validation_failed`", async () => {
    const { open, db } = setup();

    const response = await open("nope");

    expect(response.status).toBe(400);
    const error = await errorOf(response);
    expect(error.code).toBe("validation_failed");
    expect(error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "settlementId" })]),
    );
    expect(db.calls).toHaveLength(0);
  });

  it("Given no such settlement in the business, when it is opened, then 404 `not_found`", async () => {
    const { open, db } = setup();

    const response = await open(uuid(0xdff));

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls.some((c) => c.text.includes("analytics.settle_up("))).toBe(true);
  });
});

describe("settle-ups permissions", () => {
  it("Given the owner, when they list settle-ups, then they get every tech's", async () => {
    const { list, db } = setup();

    const response = await list();

    const body = await pageOf(response);
    expect(new Set(body.items.map((i) => i.techId))).toEqual(new Set([DANI, MIKE]));
    expect(db.calls[0]?.userId).toBe(AVI);
  });

  it("Given a tech, when they list settle-ups with no `techId`, then they get only their own and `techs` has only them", async () => {
    const { list, db } = setup();

    const response = await list("", { token: "dani" });

    expect(response.status).toBe(200);
    const body = await pageOf(response);
    expect(body.items.map((i) => i.techId)).toEqual([DANI, DANI]);
    expect(body.techs).toEqual([{ techId: DANI, name: "Dani" }]);
    expect(db.calls[0]?.userId).toBe(DANI);
  });

  it("Given a tech, when they list with another tech's `techId`, then they get 404 `not_found`", async () => {
    const { list, db } = setup();

    const response = await list(`&techId=${MIKE}`, { token: "dani" });

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls.some((c) => c.text.includes("analytics.settle_ups("))).toBe(true);
  });

  it("Given a tech, when they open another tech's settle-up, then they get 404 `not_found`", async () => {
    const { open, db } = setup();

    const response = await open(miksDec12Later.id, { token: "dani" });

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls.some((c) => c.text.includes("analytics.settle_up("))).toBe(true);
  });

  it("Given a tech, when they open their own settle-up, then they get it", async () => {
    const { open, db } = setup();

    const response = await open(danisDec12.id, { token: "dani" });

    expect(response.status).toBe(200);
    expect((await detailOf(response)).settleUp.techId).toBe(DANI);
    expect(db.calls[0]?.userId).toBe(DANI);
  });

  it("Given a dispatcher (no `balance.view_own`), when they list or open settle-ups, then they get 403 `permission_denied`", async () => {
    const { list, open, db } = setup();

    const listed = await list("", { token: "dina" });
    const opened = await open(danisDec12.id, { token: "dina" });

    expect(listed.status).toBe(403);
    expect((await errorOf(listed)).code).toBe("permission_denied");
    expect(opened.status).toBe(403);
    expect((await errorOf(opened)).code).toBe("permission_denied");
    expect(db.calls).toHaveLength(0);
  });

  it("Given the owner of business A, when they list settle-ups of business B or open a settlement of business B, then they get 404 `not_found`", async () => {
    const { list, open } = setup({ rows: [bobsElsewhere] });

    expect((await list()).status).toBe(200);
    const listed = await list("", { businessId: OTHER_BUSINESS });
    const opened = await open(bobsElsewhere.id, { businessId: OTHER_BUSINESS });
    const crossed = await open(bobsElsewhere.id);

    expect(listed.status).toBe(404);
    expect(opened.status).toBe(404);
    expect(crossed.status).toBe(404);
    expect((await errorOf(listed)).code).toBe("not_found");
    expect((await errorOf(crossed)).code).toBe("not_found");
  });

  it("Given an owner whose `balance.view_all` was removed after the token, when they open another tech's settle-up, then they get 404 `not_found`", async () => {
    const { open, db } = setup();

    const response = await open(danisDec12.id, { token: "otto" });

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls.some((c) => c.text.includes("analytics.settle_up("))).toBe(true);
  });
});

// Spec: agent-os/specs/2026-12-26-0900-tax-on-top/b721.md (B721).
describe("GET /v1/settle-ups/{settlementId} with tax", () => {
  it("R17. Given a settle-up with a taxed job, when it is opened, then `collectedCents` is what customers paid, `taxCents` the tax in it, and the job's `amountCents` stays before tax", async () => {
    const taxed = job({ amount_cents: 10000, tax_cents: 800 });
    const plain = job({ job_id: JOB_CARD, number: 1042, amount_cents: 5000, tax_cents: 0 });
    const { open } = setup({ jobs: [taxed, plain] });

    const body = await detailOf(await open(danisDec12.id));

    expect(body.totals).toMatchObject({ jobsClosed: 2, collectedCents: 15800, taxCents: 800 });
    expect(body.jobs.map((one) => [one.amountCents, one.taxCents])).toEqual([
      [10000, 800],
      [5000, 0],
    ]);
  });
});

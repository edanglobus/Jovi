import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb, dbRefused } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["job.view_all", "job.create"] } },
  tech: { userId: OLIVE, businesses: { [BUSINESS]: ["job.accept", "job.update_status"] } },
};

function setup(refuse = false) {
  const db = createFakeDb(() => {
    if (refuse) throw dbRefused("only someone who sees every job reads the board");
    return [
      {
        answer: {
          time_zone: "America/New_York",
          day: "2026-12-14",
          open_now: [
            {
              id: JOB,
              number: 1001,
              customer_name: "Derrick Cho",
              status: "offered",
              urgent: false,
              scheduled_at: null,
              job_type: { name: "Car lockout", icon: "car" },
              tech_id: null,
              tech_name: null,
              since: "2026-12-14T15:00:00+00:00",
              offered_to: 3,
              amount_cents: null,
              tax_cents: null,
            },
          ],
          today: [],
          closed: [],
          revenue_cents: 18000,
          owed_jobs: [],
          needs_you: [],
          needs_you_count: 0,
          unpaid: null,
          coming_up: { jobs: [], count: 0 },
          techs: [],
          totals: { jobs: 0, done: 0, in_progress: 0, booked_cents: 0, techs_owe_cents: null },
          settle_up_on: "2026-12-18",
        },
      },
    ];
  });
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
  const get = (business: string = BUSINESS, token = "olive") =>
    app.request(`/v1/board?businessId=${business}`, {
      headers: { authorization: `Bearer ${token}` },
    });
  return { get, db };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("GET /v1/board", () => {
  it("given the owner, when they read the board, then they get 200 with the lists, the business day and revenue", async () => {
    const { get, db } = setup();
    const response = await get();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      timeZone: "America/New_York",
      day: "2026-12-14",
      openNow: [expect.objectContaining({ id: JOB, offeredTo: 3, techName: null })],
      today: [],
      closed: [],
      revenueCents: 18000,
      needsYou: [],
      needsYouCount: 0,
      unpaid: null,
      comingUp: { jobs: [], count: 0 },
      techs: [],
      totals: {
        jobs: 0,
        done: 0,
        inProgress: 0,
        bookedCents: 0,
        techsOweCents: null,
        leftCents: null,
        leftWithTaxCents: null,
        paidCents: 18_000,
        paidBeforeTaxCents: 18_000,
      },
      settleUpOn: "2026-12-18",
    });
    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS] });
  });

  it("given a business the caller is not in, when they read the board, then 404 and the database is not asked", async () => {
    const { get, db } = setup();
    const response = await get(OTHER_BUSINESS);
    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls).toHaveLength(0);
  });

  it("given a tech without job.view_all, when they read the board, then 403 permission_denied and the database is not asked", async () => {
    const { get, db } = setup();
    const response = await get(BUSINESS, "tech");
    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(db.calls).toHaveLength(0);
  });

  it("given a business id that is not a uuid, when the board is read, then 400 validation_failed", async () => {
    const { get } = setup();
    const response = await get("nope");
    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
  });

  it("given a token that still allows it but the database refuses (disabled since), when the board is read, then 403 permission_denied with no database words", async () => {
    const { get } = setup(true);
    const response = await get();
    expect(response.status).toBe(403);
    const text = await response.text();
    expect(JSON.parse(text).error.code).toBe("permission_denied");
    expect(text).not.toMatch(/sees every job/);
  });

  // Spec: agent-os/specs/2026-12-15-1150-board-row-details
  it("given a job for a customer named Derrick Cho, when the owner asks the board, then its row carries customerName and no customer phone or address", async () => {
    const { get } = setup();

    const response = await get();

    expect(response.status).toBe(200);
    const row = ((await response.json()) as { openNow: Record<string, unknown>[] }).openNow[0];
    expect(row).toMatchObject({ number: 1001, customerName: "Derrick Cho" });
    expect(row).not.toHaveProperty("customer_name");
    expect(row).not.toHaveProperty("phone");
    expect(row).not.toHaveProperty("address");
  });
});

// Spec: agent-os/specs/2026-12-19-0200-cheap-reads (B179).
describe("GET /v1/board is never cached (B179)", () => {
  it("Given a read not marked `revalidate` (the board), when it is answered, then it has `Cache-Control: no-store` and no `ETag`", async () => {
    const { get } = setup();

    const res = await get();

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("etag")).toBeNull();
  });
});

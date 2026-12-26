// Spec: agent-os/specs/2026-12-22-1800-jobs-table-api (B371). These tests check what the route
// refuses before or because of the database. Rows, groups, totals and pages come from
// jobs.jobs_table, so they run on a real Postgres: jobs-table.routes.db.test.ts.
import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { encodeCursor, encodeCursorValue } from "../../../../platform/cursor";
import { createFakeDb, dbRefused } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-000000000101";

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["job.view_all"] } },
  mike: { userId: MIKE, businesses: { [BUSINESS]: ["job.accept", "job.update_status"] } },
  both: {
    userId: OLIVE,
    businesses: { [BUSINESS]: ["job.view_all"], [OTHER_BUSINESS]: ["job.update_status"] },
  },
};

/** The database refuses every call, so a 403 with one call shows the request got that far. */
function setup() {
  const db = createFakeDb(() => {
    throw dbRefused("no job.view_all in this business");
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
  const table = async (body: unknown, token = "olive") => {
    const response = await app.request("/v1/jobs-table/search", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    const { error } = (await response.json()) as ApiError;
    return { status: response.status, code: error.code, paths: error.details?.map((d) => d.path) };
  };
  return { table, db };
}

const START = "2026-12-14T19:00:00.123456+00:00";
const forged = (moment: string, start: string) => encodeCursorValue([moment, 3, 0, start, JOB]);

describe("POST /v1/jobs-table/search", () => {
  it.each([
    ["not ours", "not-ours"],
    ["JSON of another shape", Buffer.from('{"at":1}').toString("base64url")],
    ["moment in year 0000", forged("0000-01-01T00:00:00Z", START)],
    ["start with offset +23:59", forged(START, "2026-12-14T19:00:00+23:59")],
    ["one from searchJobs", encodeCursor("2026-12-14T19:00:00.123456+00:00", JOB)],
  ])(
    "Given a broken cursor, or one from `searchJobs` (%s), then the answer is 400 `validation_failed`",
    async (_, cursor) => {
      const { table, db } = setup();

      const answer = await table({ businessId: BUSINESS, cursor });

      expect(answer).toEqual({ status: 400, code: "validation_failed", paths: ["cursor"] });
      expect(db.calls).toHaveLength(0);
    },
  );

  it("Given no `businessId`, then the answer is 400 `validation_failed`", async () => {
    const { table, db } = setup();

    const answer = await table({});

    expect(answer).toEqual({ status: 400, code: "validation_failed", paths: ["businessId"] });
    expect(db.calls).toHaveLength(0);
  });

  it("Given a tech without `job.view_all`, when they read the table, then the answer is 403 `permission_denied` and nothing about any job, their own too", async () => {
    const { table, db } = setup();

    const answer = await table({ businessId: BUSINESS }, "mike");

    expect(answer).toMatchObject({ status: 403, code: "permission_denied" });
    expect(db.calls).toHaveLength(0);
  });

  // The contract came with the spec, so these two hold already.
  it.each([1000, 1042.5, 2_147_483_648])(
    "Given `number` is 1000, 1042.5 or over int32 (%s), then 400 `validation_failed`",
    async (number) => {
      const { table, db } = setup();

      const answer = await table({ businessId: BUSINESS, number });

      expect(answer).toEqual({ status: 400, code: "validation_failed", paths: ["number"] });
      expect(db.calls).toHaveLength(0);
    },
  );

  it("Given a tech without `job.view_all`, when they ask the Jobs table for a number, then 403, also for their own job", async () => {
    const { table, db } = setup();

    const answer = await table({ businessId: BUSINESS, number: 1042 }, "mike");

    expect(answer).toMatchObject({ status: 403, code: "permission_denied" });
    expect(db.calls).toHaveLength(0);
  });

  it("Given an owner of business A, when they ask for business B, then the answer is 404 `not_found`", async () => {
    const { table, db } = setup();

    const own = await table({ businessId: BUSINESS });
    const other = await table({ businessId: OTHER_BUSINESS });

    // The control: their own business does reach the database.
    expect(own.status).toBe(403);
    expect(db.calls).toHaveLength(1);
    expect(other).toMatchObject({ status: 404, code: "not_found" });
  });

  it("Given a person who owns A and is a tech in B, when they ask for B, then the answer is 403", async () => {
    const { table, db } = setup();

    const answer = await table({ businessId: OTHER_BUSINESS }, "both");

    expect(answer).toMatchObject({ status: 403, code: "permission_denied" });
    expect(db.calls).toHaveLength(0);
  });
});

// Analytics contract tests.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as shared from "../index";
import {
  apiRoutes,
  exportCompare,
  exportJobs,
  getMonthByArea,
  getOwnerInsights,
  getOwnMonth,
  getOwnWeek,
  getReturningCustomers,
  listCallAgain,
  monthSchema,
  myMonthSchema,
} from "../index";
import { buildOpenApi } from "./openapi";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";

// B239 acceptance, contract side: the compare export's body.
// Spec: agent-os/specs/2026-12-18-2130-compare-export
describe("analytics contract: compare export", () => {
  it("CE10. given months 2026-11 and 2025-11, when the compare export body is parsed, then it passes as POST /v1/exports/compare with export.run access", () => {
    const body = exportCompare.body.parse({
      businessId: BUSINESS,
      month: "2026-11",
      with: "2025-11",
    });

    expect(body).toEqual({ businessId: BUSINESS, month: "2026-11", with: "2025-11" });
    expect(exportCompare.method).toBe("post");
    expect(exportCompare.path).toBe("/v1/exports/compare");
    expect(exportCompare.access).toBe("export.run");
    expect(apiRoutes).toContain(exportCompare);
  });

  it("CE10. given month equal to with, when the compare export body is parsed, then it fails", () => {
    const parsed = exportCompare.body.safeParse({
      businessId: BUSINESS,
      month: "2026-11",
      with: "2026-11",
    });

    expect(parsed.success).toBe(false);
  });

  it.each([
    ["not yyyy-mm", "2026-11-01", "2025-11"],
    ["month 13", "2026-13", "2025-11"],
    ["year 0000", "0000-11", "2025-11"],
    ["a wrong with", "2026-11", "Nov 2025"],
  ])(
    "CE10. given a month that is %s, when the compare export body is parsed, then it fails",
    (_, month, other) => {
      const parsed = exportCompare.body.safeParse({ businessId: BUSINESS, month, with: other });

      expect(parsed.success).toBe(false);
    },
  );

  it("CE10. given the compare export route, when its errors are read, then they are 400 validation_failed, 403 permission_denied, 404 not_found and 422 export_too_large", () => {
    const codes = exportCompare.errors.map((error) => [error.status, error.code]);

    expect(codes).toEqual([
      [400, "validation_failed"],
      [403, "permission_denied"],
      [404, "not_found"],
      [422, "export_too_large"],
    ]);
  });
});

// B242 acceptance, contract side: the month by area route.
// Spec: agent-os/specs/2026-12-19-0105-month-by-area
describe("analytics contract: month by area", () => {
  it("given the route list, when it is read, then getMonthByArea is served as GET /v1/insights/areas, signed-in only, with 400 and 404", () => {
    const codes = getMonthByArea.errors.map((error) => [error.status, error.code]);

    expect(apiRoutes).toContain(getMonthByArea);
    expect([getMonthByArea.method, getMonthByArea.path, getMonthByArea.access]).toEqual([
      "get",
      "/v1/insights/areas",
      "signed_in",
    ]);
    expect(codes).toEqual([
      [400, "validation_failed"],
      [404, "not_found"],
    ]);
  });

  it("given a businessId that is not a uuid, or a month 2026-13, when the query is parsed, then it fails", () => {
    const badBusiness = getMonthByArea.query.safeParse({ businessId: "nope", month: "2026-11" });
    const badMonth = getMonthByArea.query.safeParse({ businessId: BUSINESS, month: "2026-13" });

    expect([badBusiness.success, badMonth.success]).toEqual([false, false]);
  });
});

// B458 acceptance, contract side: the owner insights route.
// Spec: agent-os/specs/2026-12-23-0004-owner-insights-api
describe("analytics contract: owner insights", () => {
  it("given the route list, when it is read, then getOwnerInsights is served as GET /v1/insights/owner for analytics.view_all, with 400, 403 and 404", () => {
    const codes = getOwnerInsights.errors.map((error) => [error.status, error.code]);

    expect(apiRoutes).toContain(getOwnerInsights);
    expect([getOwnerInsights.method, getOwnerInsights.path, getOwnerInsights.access]).toEqual([
      "get",
      "/v1/insights/owner",
      "analytics.view_all",
    ]);
    expect(codes).toEqual([
      [400, "validation_failed"],
      [403, "permission_denied"],
      [404, "not_found"],
    ]);
  });

  it("given a wrong businessId, techId or month, when the query is parsed, then it fails", () => {
    const queries = [
      { businessId: "nope" },
      { businessId: BUSINESS, techId: "nope" },
      { businessId: BUSINESS, month: "2026-13" },
    ];

    const passed = queries.map((query) => getOwnerInsights.query.safeParse(query).success);

    expect(passed).toEqual([false, false, false]);
  });
});

// B236 acceptance, contract side: the personal monthly goal (B159) is gone.
// Spec: agent-os/specs/2026-12-19-0200-remove-monthly-goal
describe("remove monthly goal: contract", () => {
  it("given the route list, when it is read, then no route has the path /v1/insights/goal and no setMonthlyGoal is exported from @jovi/shared", () => {
    const paths = apiRoutes.map((route) => route.path);

    expect(paths).not.toContain("/v1/insights/goal");
    expect("setMonthlyGoal" in shared).toBe(false);
  });

  it("given a myMonth answer, when it is parsed, then it has no goalCents (a goalCents key is stripped and never required)", () => {
    const base = { averageEarningsCents: 9659, bestDays: [0, 0, 0, 0, 0, 0, 0], byJobType: [] };

    const without = myMonthSchema.safeParse(base);
    const withKey = myMonthSchema.safeParse({ ...base, goalCents: 450000 });

    expect(without.success).toBe(true);
    expect(withKey.success).toBe(true);
    expect(withKey.data).toEqual(base);
  });
});

// B173 acceptance "Contract": large job-list exports on the queue.
// Spec: agent-os/specs/2026-12-20-1910-large-export-queue
describe("analytics contract: large exports on the queue", () => {
  const EXPORT = "0193b6a0-7c00-7000-8000-0000000000e1";

  it("LE1. Given the queue export body, when it has an id, filters and a businessId, then it passes as `POST /v1/exports/jobs/queue` with `export.run` access and a 202 answer", () => {
    const body = { id: EXPORT, businessId: BUSINESS, statuses: ["done"], q: "lopez" };

    const parsed = shared.queueJobsExport.body.safeParse(body);

    expect(parsed.success).toBe(true);
    expect(apiRoutes).toContain(shared.queueJobsExport);
    expect([
      shared.queueJobsExport.method,
      shared.queueJobsExport.path,
      shared.queueJobsExport.access,
      shared.queueJobsExport.response.status,
    ]).toEqual(["post", "/v1/exports/jobs/queue", "export.run", 202]);
    expect(apiRoutes).toContain(shared.getExport);
    expect([shared.getExport.method, shared.getExport.path, shared.getExport.access]).toEqual([
      "get",
      "/v1/exports/{exportId}",
      "export.run",
    ]);
  });

  it.each([
    ["businessId is missing", { id: EXPORT }],
    [
      "minAmountCents is above maxAmountCents",
      { id: EXPORT, businessId: BUSINESS, minAmountCents: 5000, maxAmountCents: 4000 },
    ],
  ])("LE2. Given the queue export body, when %s, then it fails", (_, body) => {
    const parsed = shared.queueJobsExport.body.safeParse(body);

    expect(parsed.success).toBe(false);
  });

  it("LE3. Given the two routes, when their errors are read, then queue lists 400, 403, 404, 409 `export_id_taken`, 422 `export_too_large`, 429 `too_many_exports`, and get lists 400, 403, 404, 503 `storage_unavailable`", () => {
    const queue = shared.queueJobsExport.errors.map((error) => [error.status, error.code]);

    const get = shared.getExport.errors.map((error) => [error.status, error.code]);

    expect(queue).toEqual([
      [400, "validation_failed"],
      [403, "permission_denied"],
      [404, "not_found"],
      [409, "export_id_taken"],
      [422, "export_too_large"],
      [429, "too_many_exports"],
    ]);
    expect(get).toEqual([
      [400, "validation_failed"],
      [403, "permission_denied"],
      [404, "not_found"],
      [503, "storage_unavailable"],
    ]);
  });

  it("LE4. Given `EXPORT_INSTANT_MAX_JOBS`, when read, then it is 2,000 and below `EXPORT_MAX_JOBS`", () => {
    const instant = shared.EXPORT_INSTANT_MAX_JOBS;

    expect(instant).toBe(2_000);
    expect(instant).toBeLessThan(shared.EXPORT_MAX_JOBS);
  });
});

// Spec: agent-os/specs/2026-12-21-0230-instant-export-limit (B304)
describe("analytics contract: instant export limit (B304)", () => {
  it("IL8. Given the `exportJobs` contract, when its 422 `export_too_large` is read, then its text names `EXPORT_INSTANT_MAX_JOBS` and `queueJobsExport`, and `openapi.yaml` matches (drift test)", () => {
    const openapi = readFileSync(
      new URL("../../../../apps/api/openapi.yaml", import.meta.url),
      "utf8",
    ).replace(/\s+/g, " ");

    const tooLarge = exportJobs.errors.find((e) => e.code === "export_too_large");
    const built = JSON.stringify(buildOpenApi([exportJobs]));

    expect(tooLarge?.status).toBe(422);
    expect(tooLarge?.when).toContain("EXPORT_INSTANT_MAX_JOBS");
    expect(tooLarge?.when).toContain("queueJobsExport");
    expect(built).toContain(tooLarge?.when);
    expect(openapi).toContain(`export_too_large: ${tooLarge?.when}`);
  });
});

// B464 acceptance, contract side.
// Spec: agent-os/specs/2026-12-23-0007-returning-customers-api
describe("analytics contract: customers who come back", () => {
  it("given the route list, when it is read, then getReturningCustomers and listCallAgain are served", () => {
    const served = [getReturningCustomers, listCallAgain].map((route) => apiRoutes.includes(route));

    expect(served).toEqual([true, true]);
  });

  it("given month `0001-03` or `0000-11`, then the month is refused; `0002-01` passes", () => {
    const passed = ["0000-11", "0001-03", "0002-01"].map((m) => monthSchema.safeParse(m).success);

    expect(passed).toEqual([false, false, true]);
  });
});

// B459 acceptance, contract side.
// Spec: agent-os/specs/2026-12-23-0031-tech-pay-days
describe("analytics contract: a tech's own pay", () => {
  it("given the route list, when it is read, then getOwnMonth and getOwnWeek are served to `balance.view_own`", () => {
    const routes = [getOwnMonth, getOwnWeek];

    const served = routes.map((route) => apiRoutes.includes(route));

    expect(served).toEqual([true, true]);
    expect(routes.map((route) => [route.method, route.path, route.access])).toEqual([
      ["get", "/v1/insights/own-month", "balance.view_own"],
      ["get", "/v1/insights/own-week", "balance.view_own"],
    ]);
  });

  it("given a wrong businessId, techId, month or day (February 30, year 0001), when the query is parsed, then it fails", () => {
    const wrong = [
      getOwnMonth.query.safeParse({ businessId: "nope" }),
      getOwnMonth.query.safeParse({ businessId: BUSINESS, techId: "nope" }),
      getOwnMonth.query.safeParse({ businessId: BUSINESS, month: "2026-13" }),
      getOwnMonth.query.safeParse({ businessId: BUSINESS, month: "0001-03" }),
      getOwnWeek.query.safeParse({ businessId: BUSINESS, day: "2026-02-30" }),
      getOwnWeek.query.safeParse({ businessId: BUSINESS, day: "0001-06-01" }),
    ];

    const passed = wrong.map((query) => query.success);

    expect(passed).toEqual(Array(wrong.length).fill(false));
  });
});

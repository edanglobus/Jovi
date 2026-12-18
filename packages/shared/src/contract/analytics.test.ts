// B159 acceptance, contract side: a tech's personal monthly goal.
// Spec: agent-os/specs/2026-12-15-0110-monthly-goal
import { describe, expect, it } from "vitest";
import {
  apiRoutes,
  exportCompare,
  getMonthByArea,
  MAX_MONTHLY_GOAL_CENTS,
  myMonthSchema,
  setMonthlyGoal,
} from "../index";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";

describe("analytics contract: monthly goal", () => {
  it("given a tech of the business, when they set a goal of 450000 cents, then the body passes and the answer is goalCents", () => {
    const body = setMonthlyGoal.body.parse({ businessId: BUSINESS, goalCents: 450000 });

    expect(body).toEqual({ businessId: BUSINESS, goalCents: 450000 });
    expect(setMonthlyGoal.response.schema.parse({ goalCents: 450000 })).toEqual({
      goalCents: 450000,
    });
    expect(setMonthlyGoal.method).toBe("put");
    expect(setMonthlyGoal.path).toBe("/v1/insights/goal");
  });

  it.each([
    ["0", 0],
    ["a negative", -1],
    ["a fraction", 4500.5],
    ["more than MAX_MONTHLY_GOAL_CENTS", MAX_MONTHLY_GOAL_CENTS + 1],
  ])("given a goal of %s, when the body is parsed, then it fails", (_, goalCents) => {
    const parsed = setMonthlyGoal.body.safeParse({ businessId: BUSINESS, goalCents });

    expect(parsed.success).toBe(false);
  });

  it("given MAX_MONTHLY_GOAL_CENTS, when it is read, then it is $1,000,000 in cents and passes as a goal", () => {
    const parsed = setMonthlyGoal.body.safeParse({
      businessId: BUSINESS,
      goalCents: MAX_MONTHLY_GOAL_CENTS,
    });

    expect(MAX_MONTHLY_GOAL_CENTS).toBe(100_000_000);
    expect(parsed.success).toBe(true);
  });

  it("given a body with no or a wrong businessId, when it is parsed, then it fails", () => {
    const none = setMonthlyGoal.body.safeParse({ goalCents: 450000 });
    const wrong = setMonthlyGoal.body.safeParse({ businessId: "nope", goalCents: 450000 });

    expect([none.success, wrong.success]).toEqual([false, false]);
  });

  it("given the route list, when it is read, then setMonthlyGoal is served and signed-in only, with 400 and 404", () => {
    const codes = setMonthlyGoal.errors.map((error) => [error.status, error.code]);

    expect(apiRoutes).toContain(setMonthlyGoal);
    expect(setMonthlyGoal.access).toBe("signed_in");
    expect(codes).toEqual([
      [400, "validation_failed"],
      [404, "not_found"],
    ]);
  });

  it("given a tech with a goal of 450000 or no goal, when myMonth is parsed, then goalCents is 450000 or null", () => {
    const base = { averageEarningsCents: 9659, bestDays: [0, 0, 0, 0, 0, 0, 0], byJobType: [] };

    const withGoal = myMonthSchema.parse({ ...base, goalCents: 450000 });
    const noGoal = myMonthSchema.parse({ ...base, goalCents: null });

    expect(withGoal.goalCents).toBe(450000);
    expect(noGoal.goalCents).toBeNull();
  });

  it("given myMonth with no goalCents at all, when it is parsed, then it fails (null means no goal)", () => {
    const base = { averageEarningsCents: 9659, bestDays: [0, 0, 0, 0, 0, 0, 0], byJobType: [] };

    const parsed = myMonthSchema.safeParse(base);

    expect(parsed.success).toBe(false);
  });
});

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

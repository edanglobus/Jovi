// B159 acceptance, contract side: a tech's personal monthly goal.
// Spec: agent-os/specs/2026-12-15-0110-monthly-goal
import { describe, expect, it } from "vitest";
import { apiRoutes, MAX_MONTHLY_GOAL_CENTS, myMonthSchema, setMonthlyGoal } from "../index";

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

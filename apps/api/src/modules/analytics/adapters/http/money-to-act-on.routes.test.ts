// B463 acceptance, API side, with a fake database that answers raw sums
// (supabase/tests/money_to_act_on.sql decides them).
// Spec: agent-os/specs/2026-12-24-0530-insights-to-act-on
import type { ApiError, MoneyToActOn } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb, dbRefused } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["analytics.view_all"] } },
  noAnalytics: { userId: ANN, businesses: { [BUSINESS]: ["customer.view", "job.view_all"] } },
  outsider: { userId: ANN, businesses: { [OTHER_BUSINESS]: ["analytics.view_all"] } },
};

// Keys the answer must never pass on.
const personal = { customer_id: ANN, name: "Grace", phone: "+15551463001", address: "7 Cedar Ct" };
const sums = {
  outcome: "ok",
  time_zone: "America/New_York",
  unpaid_days: [{ days: 40, invoices: 1, total_cents: 42_000, ...personal }],
  estimates: [{ result: "waiting", total_cents: 86_000, id: ANN, email: "g@example.com" }],
};

function setup(answer: unknown = sums, refuse = false) {
  const db = createFakeDb(() => {
    if (refuse) throw dbRefused("not allowed");
    return [{ answer }];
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
  return (token = "olive", query = `businessId=${BUSINESS}`) =>
    app.request(`/v1/insights/money-to-act-on?${query}`, {
      headers: { authorization: `Bearer ${token}` },
    });
}

const codeOf = async (response: Response) => [
  response.status,
  ((await response.json()) as ApiError).error.code,
];

describe("GET /v1/insights/money-to-act-on", () => {
  it("given any answer, then it has no id, name, phone, email or address", async () => {
    const response = await setup()();

    expect(response.status, await response.clone().text()).toBe(200);
    const text = await response.clone().text();
    expect(text).not.toMatch(/"(id|\w*(Id|_id|[nN]ame|[pP]hone|[eE]mail|[aA]ddress))":/);
    expect(text).not.toContain("Grace");
    expect(((await response.json()) as MoneyToActOn).unpaid.totalCents).toBe(42_000);
  });

  it("given a person without `analytics.view_all`, then the answer is 403 `permission_denied`, also when they lost it after the token was issued", async () => {
    const without = await setup()("noAnalytics");
    const lost = await setup(sums, true)("olive");

    expect(await codeOf(without)).toEqual([403, "permission_denied"]);
    expect(await codeOf(lost)).toEqual([403, "permission_denied"]);
  });

  it("given a person who is not in the business, or was removed after the token, then the answer is 404 `not_found`", async () => {
    const member = await setup()("olive");
    const outsider = await setup()("outsider");
    const removed = await setup({ outcome: "not_found" })("olive");

    expect(member.status).toBe(200);
    expect(await codeOf(outsider)).toEqual([404, "not_found"]);
    expect(await codeOf(removed)).toEqual([404, "not_found"]);
  });

  it("given a wrong businessId, then the answer is 400 `validation_failed`", async () => {
    const response = await setup()("olive", "businessId=nope");

    expect(await codeOf(response)).toEqual([400, "validation_failed"]);
  });
});

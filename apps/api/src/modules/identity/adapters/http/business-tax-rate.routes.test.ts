// Spec: agent-os/specs/2026-12-24-0643-phone-estimates (B597), the saved tax rate before the database,
// and how its answers are read. The lines that need live rows are in business-tax-rate.routes.db.test.ts.
import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS_A = "0193b6a0-7c00-7000-8000-00000000000a";
const BUSINESS_B = "0193b6a0-7c00-7000-8000-00000000000b";
const TECH: Caller["businesses"] = { [BUSINESS_A]: ["job.accept", "job.close"] };

/** `answer`: what the database function gives; left out, the database must not be asked. */
function setup({
  businesses = TECH,
  answer,
}: {
  businesses?: Caller["businesses"];
  answer?: unknown;
} = {}) {
  const db = createFakeDb(() => {
    if (answer === undefined) throw new Error("the database should not be asked");
    return [{ answer }];
  });
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (): Promise<Caller> => ({ userId: ANN, businesses }),
    db,
  });
  const ask = (businessId: string, token: string | null = "t") =>
    app.request(`/v1/businesses/${businessId}/tax-rate`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
  return { ask, db };
}
const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("GET /v1/businesses/{businessId}/tax-rate (B597)", () => {
  it.each([825, 0, null])(
    "Given a business with a rate of %s, when its tech asks `getBusinessTaxRate`, then the answer is only `taxBasisPoints`",
    async (rate) => {
      const { ask } = setup({ answer: { outcome: "found", tax_basis_points: rate } });

      const response = await ask(BUSINESS_A);

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ taxBasisPoints: rate });
    },
  );

  it("Given the database says not_found (disabled, or a removed business), when they ask, then they get 404 `not_found`", async () => {
    const { ask } = setup({ answer: { outcome: "not_found" } });

    const response = await ask(BUSINESS_A);
    const error = await errorOf(response);

    expect(response.status).toBe(404);
    expect(error.code).toBe("not_found");
    expect(error.message).not.toBe("No such route");
  });

  it.each<[string, Caller["businesses"]]>([
    ["in no business of theirs", { [BUSINESS_A]: ["job.accept"] }],
    [
      "in this business, though they hold it in another",
      { [BUSINESS_A]: ["job.accept"], [BUSINESS_B]: ["job.close"] },
    ],
  ])(
    "Given a member without `job.close` %s, when they ask, then they get 403 `permission_denied`",
    async (_, businesses) => {
      const { ask, db } = setup({ businesses });

      const response = await ask(BUSINESS_A);

      expect(response.status).toBe(403);
      expect((await errorOf(response)).code).toBe("permission_denied");
      expect(db.calls).toEqual([]);
    },
  );

  it("Given a tech of business A, when they ask for B, then they get 404 `not_found`", async () => {
    const { ask, db } = setup();

    const response = await ask(BUSINESS_B);
    const error = await errorOf(response);

    expect(response.status).toBe(404);
    expect(error.code).toBe("not_found");
    expect(error.message).not.toBe("No such route");
    expect(db.calls).toEqual([]);
  });

  it("Given no token, when the rate is asked, then the answer is 401", async () => {
    const { ask, db } = setup();

    const response = await ask(BUSINESS_A, null);

    expect(response.status).toBe(401);
    expect(db.calls).toEqual([]);
  });

  it("Given a businessId that is not a uuid, when the rate is asked, then the answer is 400 `validation_failed`", async () => {
    const { ask, db } = setup();

    const response = await ask("not-a-uuid");

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(db.calls).toEqual([]);
  });
});

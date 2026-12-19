// Spec: agent-os/specs/2026-12-15-1150-business-time-zone (B164), lines answered before the
// database. The lines that need live rows are in identity.routes.db.test.ts.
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

/** A tech of business A; the database must never be reached in these tests. */
function setup() {
  const db = createFakeDb(() => {
    throw new Error("the database should not be asked");
  });
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (): Promise<Caller> => ({
      userId: ANN,
      businesses: { [BUSINESS_A]: ["job.accept"] },
    }),
    db,
  });
  const ask = (businessId: string, token: string | null = "t") =>
    app.request(`/v1/businesses/${businessId}/time-zone`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
  return { ask, db };
}

describe("GET /v1/businesses/{businessId}/time-zone before the database", () => {
  it("given a businessId that is not a uuid, when asked, then the answer is 400 validation_failed", async () => {
    const { ask, db } = setup();

    const response = await ask("not-a-uuid");

    expect(response.status).toBe(400);
    expect(((await response.json()) as ApiError).error.code).toBe("validation_failed");
    expect(db.calls).toEqual([]);
  });

  it("given no Bearer token, when asked, then the answer is 401", async () => {
    const { ask, db } = setup();

    const response = await ask(BUSINESS_A, null);

    expect(response.status).toBe(401);
    expect(db.calls).toEqual([]);
  });

  it("given a user of business A, when they ask for business B's time zone, then the answer is 404 not_found and no zone", async () => {
    const { ask, db } = setup();

    const response = await ask(BUSINESS_B);
    const answer = (await response.json()) as ApiError & { timeZone?: string };

    expect(response.status).toBe(404);
    expect(answer.error.code).toBe("not_found");
    expect(answer.error.message).not.toBe("No such route");
    expect(answer.timeZone).toBeUndefined();
    expect(db.calls).toEqual([]);
  });
});

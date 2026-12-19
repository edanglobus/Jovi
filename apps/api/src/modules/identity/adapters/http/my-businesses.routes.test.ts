// Spec: agent-os/specs/2026-12-19-1430-new-job-business-picker (B80), API lines answered without
// live rows. The lines that need live rows are in identity.routes.db.test.ts.
import type { ApiError } from "@jovi/shared";
import postgres from "postgres";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS_A = "0193b6a0-7c00-7000-8000-00000000000a";

/** Postgres error the db mapper turns into 503 database_busy. */
const busy = () =>
  new postgres.PostgresError({
    code: "57014",
    message: "canceling statement due to statement timeout",
  });

/** An owner of business A; `answer` is what every database call does. */
function setup(answer: () => unknown[]) {
  const db = createFakeDb(answer);
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (): Promise<Caller> => ({
      userId: ANN,
      businesses: { [BUSINESS_A]: ["job.create"] },
    }),
    db,
  });
  const ask = (token: string | null = "t") =>
    app.request("/v1/me/businesses", {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
  return { ask, db };
}

describe("GET /v1/me/businesses without live rows", () => {
  it("Given no token, when the route is called, then the answer is 401 not_signed_in", async () => {
    const { ask, db } = setup(() => {
      throw new Error("the database should not be asked");
    });

    const response = await ask(null);

    expect(response.status).toBe(401);
    expect(((await response.json()) as ApiError).error.code).toBe("not_signed_in");
    expect(db.calls).toEqual([]);
  });

  it("Given the database takes too long, when the route is called, then the answer is 503 database_busy", async () => {
    const { ask, db } = setup(() => {
      throw busy();
    });

    const response = await ask();

    expect(response.status).toBe(503);
    expect(((await response.json()) as ApiError).error.code).toBe("database_busy");
    expect(db.calls.length).toBeGreaterThan(0);
  });
});

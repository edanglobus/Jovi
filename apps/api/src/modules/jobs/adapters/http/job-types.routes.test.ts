// Spec: agent-os/specs/2026-12-14-1150-create-job-screen
import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb, dbRefused } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BOB = "0193b6a0-7c00-7000-8000-0000000000b0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["job.create"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept"] } },
  bob: { userId: BOB, businesses: { [OTHER_BUSINESS]: ["job.create"] } },
};

const carLockout = {
  id: "0193b6a0-7c00-7000-8000-0000000000e1",
  key: "car_lockout",
  name: "Car lockout",
  icon: "car",
  duration_minutes: 30,
  price_min_cents: 9500,
  price_max_cents: 18500,
  fields: [{ key: "vehicle_make", label: "Vehicle make", type: "text", required: true }],
};

function setup() {
  const db = createFakeDb(() => [{ answer: [carLockout] }]);
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const caller = callers[token];
      if (!caller) throw new Error("unknown test token");
      return caller;
    },
    db,
  });
  const get = (query: string, token = "olive") =>
    app.request(`/v1/job-types${query}`, { headers: { authorization: `Bearer ${token}` } });
  return { db, get };
}

describe("GET /v1/job-types", () => {
  it("Given a member of the business, when they list job types, then they get them with their custom fields", async () => {
    const { db, get } = setup();
    const res = await get(`?businessId=${BUSINESS}`);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      jobTypes: [
        {
          id: carLockout.id,
          key: "car_lockout",
          name: "Car lockout",
          icon: "car",
          durationMinutes: 30,
          priceMinCents: 9500,
          priceMaxCents: 18500,
          fields: carLockout.fields,
        },
      ],
    });
    expect(db.calls[0]?.userId).toBe(OLIVE);
  });

  it("Given a tech of the business, when they list job types, then they get them too", async () => {
    const { get } = setup();
    expect((await get(`?businessId=${BUSINESS}`, "ann")).status).toBe(200);
  });

  it("Given someone not in the business, when they ask, then the answer is 404 and the database is not asked", async () => {
    const { db, get } = setup();
    const res = await get(`?businessId=${BUSINESS}`, "bob");

    expect(res.status).toBe(404);
    expect(((await res.json()) as ApiError).error.code).toBe("not_found");
    expect(db.calls).toHaveLength(0);
  });

  it("Given no business id, when they ask, then the answer is 400 validation_failed", async () => {
    const { get } = setup();
    const res = await get("");
    expect(res.status).toBe(400);
    expect(((await res.json()) as ApiError).error.code).toBe("validation_failed");
  });
});

describe("GET /v1/job-types with a stale token", () => {
  it("Given a token that still names the business but the database says no (removed since), when they ask, then the answer is 403 permission_denied", async () => {
    const db = createFakeDb(() => {
      throw dbRefused("only a member of the business can list its job types");
    });
    const app = createApp({
      logger: createLogger("fatal"),
      errorReporter: createFakeErrorReporter(),
      verifyToken: async () => callers.ann as Caller,
      db,
    });
    const res = await app.request(`/v1/job-types?businessId=${BUSINESS}`, {
      headers: { authorization: "Bearer ann" },
    });

    expect(res.status).toBe(403);
    expect(((await res.json()) as ApiError).error.code).toBe("permission_denied");
  });
});

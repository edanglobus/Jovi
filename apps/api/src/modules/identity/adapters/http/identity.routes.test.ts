import { type ApiError, tradePacks } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const body = {
  id: BUSINESS,
  name: "Key Pro",
  timeZone: "America/New_York",
  tradePack: "locksmith",
};

type Outcome =
  | "created"
  | "id_taken"
  | "phone_not_verified"
  | "unknown_time_zone"
  | "business_limit_reached"
  | "phone_taken";

/** A database that keeps the first business it is given, like identity.create_business. */
function setup(outcome: Outcome = "created") {
  let saved: Record<string, unknown> | undefined;
  const db = createFakeDb((text, params) => {
    if (text.includes("create_business")) {
      if (outcome !== "created") return [{ answer: { outcome } }];
      if (saved) return [{ answer: { outcome: "existing", business: saved } }];
      const [id, name, time_zone, default_tech_percent] = params;
      saved = { id, name, time_zone, default_tech_percent };
      return [{ answer: { outcome: "created", business: saved } }];
    }
    const types = JSON.parse(String(params[2])) as Record<string, unknown>[];
    return [
      {
        answer: types.map((t, n) => ({
          ...t,
          id: `0193b6a0-7c00-7000-8000-0000000001${String(n).padStart(2, "0")}`,
        })),
      },
    ];
  });
  const verifyToken = async (): Promise<Caller> => ({ userId: OLIVE, businesses: {} });
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken,
    db,
  });
  const post = (payload: unknown, token: string | null = "t") =>
    app.request("/v1/businesses", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    });
  return { post, db };
}

describe("POST /v1/businesses", () => {
  it("given a signed-in person, when they post a business with the locksmith pack, then they get 201 with the business and its job types", async () => {
    const { post, db } = setup();
    const response = await post({ ...body, defaultTechPercent: 40 });
    const answer = (await response.json()) as { business: unknown; jobTypes: { key: string }[] };

    expect(response.status).toBe(201);
    expect(answer.business).toEqual({
      id: BUSINESS,
      name: "Key Pro",
      timeZone: "America/New_York",
      defaultTechPercent: 40,
    });
    expect(answer.jobTypes.map((type) => type.key)).toEqual(
      tradePacks.locksmith.jobTypes.map((type) => type.key),
    );
    expect(db.calls.map((call) => call.userId)).toEqual([OLIVE, OLIVE]);
  });

  it("given no default tech percent in the body, when the business is created, then it is 35", async () => {
    const { post, db } = setup();
    await post(body);
    expect(db.calls[0]?.params[3]).toBe(35);
  });

  it("given a time zone that does not exist, when the business is posted, then the answer is 400", async () => {
    const { post, db } = setup();
    const response = await post({ ...body, timeZone: "Mars/Base" });
    expect(response.status).toBe(400);
    expect(((await response.json()) as ApiError).error.code).toBe("validation_failed");
    expect(db.calls).toEqual([]);
  });

  it("given an empty name or a percent above 100, when the business is posted, then the answer is 400", async () => {
    const { post, db } = setup();
    expect((await post({ ...body, name: "x".repeat(81) })).status).toBe(400);
    expect((await post({ ...body, name: " " })).status).toBe(400);
    expect((await post({ ...body, defaultTechPercent: 101 })).status).toBe(400);
    expect(db.calls).toEqual([]);
  });

  it("given a time zone Intl takes but Postgres does not know, when the business is posted, then the answer is 400 on timeZone", async () => {
    const response = await setup("unknown_time_zone").post({
      ...body,
      timeZone: "america/new_york",
    });
    const answer = (await response.json()) as ApiError;
    expect(response.status).toBe(400);
    expect(answer.error.code).toBe("validation_failed");
    expect(answer.error.details).toEqual([{ path: "timeZone", message: "Unknown time zone" }]);
  });

  it("given an id another person used, when the business is posted, then the answer is 409 business_id_taken", async () => {
    const response = await setup("id_taken").post(body);
    expect(response.status).toBe(409);
    expect(((await response.json()) as ApiError).error.code).toBe("business_id_taken");
  });

  it("given a person without a verified phone, when the business is posted, then the answer is 409 phone_not_verified", async () => {
    const response = await setup("phone_not_verified").post(body);
    expect(response.status).toBe(409);
    expect(((await response.json()) as ApiError).error.code).toBe("phone_not_verified");
  });

  it("given the database answers phone_taken, when the business is posted, then the answer is 409 phone_taken and no pack is loaded", async () => {
    const { post, db } = setup("phone_taken");
    const response = await post(body);
    expect(response.status).toBe(409);
    expect(((await response.json()) as ApiError).error.code).toBe("phone_taken");
    expect(db.calls.some((call) => !call.text.includes("create_business"))).toBe(false);
  });

  it("given a person who owns the most businesses, when the business is posted, then the answer is 409 business_limit_reached and no pack is loaded", async () => {
    const { post, db } = setup("business_limit_reached");
    const response = await post(body);
    expect(response.status).toBe(409);
    expect(((await response.json()) as ApiError).error.code).toBe("business_limit_reached");
    expect(db.calls.some((call) => !call.text.includes("create_business"))).toBe(false);
  });

  it("given the same body sent twice, when the second answer comes, then it is the same business", async () => {
    const { post } = setup();
    const first = await (await post(body)).json();
    const second = await post(body);
    expect(second.status).toBe(201);
    expect(await second.json()).toEqual(first);
  });

  it("given no token, when the business is posted, then the answer is 401", async () => {
    const { post, db } = setup();
    expect((await post(body, null)).status).toBe(401);
    expect(db.calls).toEqual([]);
  });
});

// B113: the database checks name and address itself; its refusals are still the caller's input.
describe("PATCH /v1/businesses/{businessId} database refusals", () => {
  function patchWith(outcome: "invalid_name" | "invalid_address") {
    const db = createFakeDb(() => [{ answer: { outcome } }]);
    const app = createApp({
      logger: createLogger("fatal"),
      errorReporter: createFakeErrorReporter(),
      verifyToken: async (): Promise<Caller> => ({
        userId: OLIVE,
        businesses: { [BUSINESS]: ["business.manage"] },
      }),
      db,
    });
    return app.request(`/v1/businesses/${BUSINESS}`, {
      method: "PATCH",
      headers: { "content-type": "application/json", authorization: "Bearer t" },
      body: JSON.stringify({ name: "Key Pro Locks" }),
    });
  }

  it("given the database answers invalid_name or invalid_address, when the owner patches, then 400 validation_failed names the field", async () => {
    const name = await patchWith("invalid_name");
    const address = await patchWith("invalid_address");

    expect([name.status, address.status]).toEqual([400, 400]);
    const [nameError, addressError] = [
      ((await name.json()) as ApiError).error,
      ((await address.json()) as ApiError).error,
    ];
    expect([nameError.code, addressError.code]).toEqual(["validation_failed", "validation_failed"]);
    expect([nameError.details?.[0]?.path, addressError.details?.[0]?.path]).toEqual([
      "name",
      "address",
    ]);
  });
});

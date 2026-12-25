// Spec: agent-os/specs/2026-12-15-0156-address-autocomplete (Routes, Permissions)
import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { type AppDeps, createApp } from "../../../../app";
import { createFakeMapsProvider, MapsUnavailable } from "../../../../integrations/maps";
import { createFakeDb, dbRefused } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { createMemoryRateLimits, type RateLimits } from "../../../../platform/rate-limit";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const TIA = "0193b6a0-7c00-7000-8000-0000000000a2";
const TOKEN = "0193b6a0-7c00-7000-8000-0000000000aa";

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["job.create"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept"] } },
  // B435: a tech who may add a job.
  tia: { userId: TIA, businesses: { [BUSINESS]: ["job.accept", "job.add_own"] } },
};

// The live job.create check (jobs.check_job_create) passes unless a test says no.
const liveAllows = () => createFakeDb(() => [{ check_job_create: null }]);

function setup(maps = createFakeMapsProvider(), db = liveAllows(), deps: Partial<AppDeps> = {}) {
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const found = callers[token];
      if (!found) throw new Error("unknown test token");
      return found;
    },
    maps,
    db,
    ...deps,
  });
  const call = (path: string, payload: unknown, token: string | null = "olive") =>
    app.request(path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    });
  const suggest = (text: string, token: string | null = "olive", businessId = BUSINESS) =>
    call("/v1/addresses/suggest", { businessId, text, sessionToken: TOKEN }, token);
  const resolve = (placeId: string, token: string | null = "olive", businessId = BUSINESS) =>
    call("/v1/addresses/resolve", { businessId, placeId, sessionToken: TOKEN }, token);
  return { maps, db, suggest, resolve };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

const downProvider = (reason: "unavailable" | "not_allowed") => {
  const maps = createFakeMapsProvider();
  const fail = async () => {
    throw new MapsUnavailable(reason);
  };
  return { ...maps, suggest: fail, resolve: fail, calls: maps.calls };
};

describe("address routes", () => {
  // Spec: agent-os/specs/2026-12-25-2100-closed-early-near-addresses (B626)
  it("Given a business that works in Austin, when 'ave' is typed, then Austin's address comes before Brooklyn's", async () => {
    const db = createFakeDb((sql) =>
      sql.includes("usual_area")
        ? [{ area: { lat: 30.27, lng: -97.74, text: null } }]
        : [{ check_job_create: null }],
    );
    const { suggest } = setup(createFakeMapsProvider(), db);

    const found = (await (await suggest("ave")).json()) as { suggestions: { placeId: string }[] };

    expect(found.suggestions[0]?.placeId).toBe("fake-9-oak-ave");
  });

  it('Given an owner of business A, when they POST /v1/addresses/suggest with "412 7th", then they get 200 with the provider\'s suggestions (at most 5)', async () => {
    const { suggest, maps } = setup();
    const expected = await maps.suggest({ text: "7th", sessionToken: TOKEN });

    const response = await suggest("412 7th");

    expect(response.status).toBe(200);
    const body = (await response.json()) as { suggestions: unknown[] };
    expect(body.suggestions.length).toBeLessThanOrEqual(5);
    expect(body.suggestions).toEqual(expected.slice(0, 5));
  });

  it("Given text under 3 characters after trim, when suggest is called, then it is 400 validation_failed and the provider is not called", async () => {
    const { suggest, maps } = setup();

    const response = await suggest("  ab ");

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(maps.calls).toHaveLength(0);
  });

  it("Given an owner, when they POST /v1/addresses/resolve with a suggested placeId, then they get 200 with address text, lat and lng", async () => {
    const { suggest, resolve } = setup();
    const found = (await (await suggest("7th ave")).json()) as {
      suggestions: { placeId: string }[];
    };

    const response = await resolve(found.suggestions[0]?.placeId ?? "");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      address: {
        text: expect.any(String),
        lat: expect.any(Number),
        lng: expect.any(Number),
        city: expect.any(String),
        postalCode: expect.any(String),
      },
    });
  });

  // Spec: agent-os/specs/2026-12-15-1140-offer-area (Places)
  it("Given an owner, when they resolve an address, then the answer has `city` and `postalCode`", async () => {
    const { resolve } = setup();

    const response = await resolve("fake-412-7th-ave");

    expect(response.status).toBe(200);
    const body = (await response.json()) as { address: Record<string, unknown> };
    expect(body.address).toMatchObject({ city: "Brooklyn", postalCode: "11215" });
  });

  it("Given a place with no city or ZIP, when an owner resolves it, then city and postalCode are null", async () => {
    const maps = createFakeMapsProvider();
    const bare = {
      ...maps,
      resolve: async () => ({
        text: "Somewhere, USA",
        lat: 40.1,
        lng: -74.2,
        city: null,
        postalCode: null,
      }),
    };
    const { resolve } = setup(bare);

    const response = await resolve("anything");

    expect(response.status).toBe(200);
    const body = (await response.json()) as { address: Record<string, unknown> };
    expect(body.address).toMatchObject({ city: null, postalCode: null });
  });

  it("Given a placeId the provider does not know, when resolve is called, then it is 404 not_found", async () => {
    const { resolve } = setup();

    const response = await resolve("unknown-place");

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
  });

  it.each(["a/b", "a.b"])(
    "Given a placeId with a slash or a dot (%s), when resolve is called, then it is 400 validation_failed and the provider is not called",
    async (placeId) => {
      const { resolve, maps } = setup();

      const response = await resolve(placeId);

      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
      expect(maps.calls).toHaveLength(0);
    },
  );

  it.each(["suggest", "resolve"] as const)(
    "Given the provider throws MapsUnavailable, when %s is called, then it is 503 maps_unavailable with no key or vendor text in the body",
    async (which) => {
      const { suggest, resolve } = setup(downProvider("not_allowed"));

      const response = await (which === "suggest" ? suggest("412 7th") : resolve("place-1"));

      expect(response.status).toBe(503);
      const body = (await response.json()) as ApiError;
      expect(body.error.code).toBe("maps_unavailable");
      expect(JSON.stringify(body)).not.toMatch(/not_allowed|google|key/i);
    },
  );

  it("Given a caller who made 60 address calls in the last minute, when they call again, then it is 429 rate_limited and the provider is not called", async () => {
    const { suggest, maps } = setup();
    for (let i = 0; i < 60; i++) await suggest("412 7th");
    const before = maps.calls.length;

    const response = await suggest("412 7th");

    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("rate_limited");
    expect(maps.calls).toHaveLength(before);
  });
});

// B178: spec agent-os/specs/2026-12-15-1948-shared-rate-limits ("Per-route limits move to the shared store").
describe("address lookup limit on the shared store", () => {
  it("Given the address lookup limit (60 per user per minute, shared by lookups, job create and job edit), when it runs on the shared store, then its route tests pass unchanged (two API instances share one count)", async () => {
    const rateLimits = createMemoryRateLimits({ now: () => Date.now() });
    const first = setup(createFakeMapsProvider(), liveAllows(), { rateLimits });
    const second = setup(createFakeMapsProvider(), liveAllows(), { rateLimits });
    for (let i = 0; i < 30; i++) expect((await first.suggest("412 7th")).status).toBe(200);
    for (let i = 0; i < 30; i++) expect((await second.resolve("place-1")).status).not.toBe(429);
    const before = first.maps.calls.length;

    const response = await first.suggest("412 7th");

    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("rate_limited");
    expect(first.maps.calls).toHaveLength(before);
  });

  it("Given a per-route limit whose store throws, when the route is called, then the call fails and the action does not run (fail closed)", async () => {
    const broken: RateLimits = {
      take: async () => {
        throw new Error("connection refused");
      },
    };
    const { suggest, maps } = setup(createFakeMapsProvider(), liveAllows(), {
      rateLimits: broken,
    });

    const response = await suggest("412 7th");

    expect(response.status).toBeGreaterThanOrEqual(500);
    expect(maps.calls).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-23-0032-tech-adds-job (B435, "Adding")
describe("address search for a tech who adds a job (B435)", () => {
  it.each(["suggest", "resolve"] as const)(
    "Given a tech, when they ask for address suggestions or an address (%s), then it works with the same limits as an owner's",
    async (which) => {
      const { suggest, resolve, maps } = setup();
      const ask = () =>
        which === "suggest" ? suggest("412 7th", "tia") : resolve("fake-412-7th-ave", "tia");

      for (let i = 0; i < 60; i++) expect((await ask()).status).toBe(200);
      const before = maps.calls.length;
      const over = await ask();

      expect(over.status).toBe(429);
      expect((await errorOf(over)).code).toBe("rate_limited");
      expect(maps.calls).toHaveLength(before);
    },
  );

  it("Given a tech with the right in one business, when they ask for another business, then 404 and the provider is not called", async () => {
    const { suggest, maps } = setup();

    const response = await suggest("412 7th", "tia", OTHER_BUSINESS);

    expect(response.status).toBe(404);
    expect(maps.calls).toHaveLength(0);
  });
});

describe("address routes permissions", () => {
  it.each(["suggest", "resolve"] as const)(
    "Given a person with neither job.create nor job.add_own (B435), when they call %s, then it is 403 permission_denied and the provider is not called",
    async (which) => {
      const { suggest, resolve, maps } = setup();

      const response = await (which === "suggest"
        ? suggest("412 7th", "ann")
        : resolve("p1", "ann"));

      expect(response.status).toBe(403);
      expect((await errorOf(response)).code).toBe("permission_denied");
      expect(maps.calls).toHaveLength(0);
    },
  );

  it.each(["suggest", "resolve"] as const)(
    "Given an owner of business A, when they call %s with business B's id, then it is 404 not_found and the provider is not called",
    async (which) => {
      const { suggest, resolve, maps } = setup();

      const response = await (which === "suggest"
        ? suggest("412 7th", "olive", OTHER_BUSINESS)
        : resolve("p1", "olive", OTHER_BUSINESS));

      expect(response.status).toBe(404);
      expect((await errorOf(response)).code).toBe("not_found");
      expect(maps.calls).toHaveLength(0);
    },
  );

  it.each(["suggest", "resolve"] as const)(
    "Given a token that still says job.create but the live check says no (a disabled tech), when they call %s, then it is 403 permission_denied and the provider is not called",
    async (which) => {
      const refused = createFakeDb(() => {
        throw dbRefused();
      });
      const { suggest, resolve, maps } = setup(createFakeMapsProvider(), refused);

      const response = await (which === "suggest" ? suggest("412 7th") : resolve("p1"));

      expect(response.status).toBe(403);
      expect((await errorOf(response)).code).toBe("permission_denied");
      expect(maps.calls).toHaveLength(0);
      expect(refused.calls).toEqual([
        { userId: OLIVE, text: "select jobs.check_job_create($1)", params: [BUSINESS] },
      ]);
    },
  );

  it("Given no sign-in, when suggest is called, then it is 401", async () => {
    const { suggest, maps } = setup();

    const response = await suggest("412 7th", null);

    expect(response.status).toBe(401);
    expect(maps.calls).toHaveLength(0);
  });
});

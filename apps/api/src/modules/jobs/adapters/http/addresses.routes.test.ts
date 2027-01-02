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
const BOB = "0193b6a0-7c00-7000-8000-0000000000a3";
const TIA = "0193b6a0-7c00-7000-8000-0000000000a2";
const TOKEN = "0193b6a0-7c00-7000-8000-0000000000aa";

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["job.create"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept"] } },
  bob: { userId: BOB, businesses: { [OTHER_BUSINESS]: ["job.create"] } },
  // B435: a tech who may add a job.
  tia: { userId: TIA, businesses: { [BUSINESS]: ["job.accept", "job.add_own"] } },
};

// The live job.create check (jobs.check_job_create) passes unless a test says no.
const liveAllows = () => checkedDb(() => "taken");

/** A database whose check of the paid feature (B678) answers `take`. */
function checkedDb(
  take: (businessId: unknown, key: unknown) => string,
  area?: { lat: number | null; lng: number | null; text: string | null },
  timeZone = "America/Chicago",
) {
  return createFakeDb((text, [businessId, , key]) => {
    if (text.includes("billing.take")) return [{ answer: { outcome: take(businessId, key) } }];
    if (text.includes("billing.give_back")) return [{ answer: { outcome: "given_back" } }];
    if (text.includes("member_time_zone")) return [{ time_zone: timeZone }];
    if (area && text.includes("usual_area")) return [{ area }];
    return [{ check_job_create: null }];
  });
}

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
    const db = checkedDb(() => "taken", { lat: 30.27, lng: -97.74, text: null });
    const { suggest } = setup(createFakeMapsProvider(), db);

    const found = (await (await suggest("ave")).json()) as { suggestions: { placeId: string }[] };

    expect(found.suggestions[0]?.placeId).toBe("fake-9-oak-ave");
  });

  // Spec: agent-os/specs/2027-01-02-0230-addresses-both-countries (B1005)
  it("Given a business in Israel's time zone, then an address in Israel is found and a US one too, Israel's first", async () => {
    const db = checkedDb(() => "taken", undefined, "Asia/Jerusalem");
    const { suggest } = setup(createFakeMapsProvider(), db);
    const placesOf = async (text: string) =>
      ((await (await suggest(text)).json()) as { suggestions: { placeId: string }[] }).suggestions;

    expect((await placesOf("kfar tavor")).map(({ placeId }) => placeId)).toEqual([
      "fake-kfar-tavor",
    ]);
    expect((await placesOf("9 oak ave")).map(({ placeId }) => placeId)).toEqual(["fake-9-oak-ave"]);
    expect((await placesOf("12 st")).at(0)?.placeId).toBe("fake-kfar-tavor");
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

  it("Given a caller who made 120 address calls in the last minute, when they call again, then it is 429 rate_limited and the provider is not called", async () => {
    const { suggest, maps } = setup();
    for (let i = 0; i < 120; i++) await suggest("412 7th");
    const before = maps.calls.length;

    const response = await suggest("412 7th");

    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("rate_limited");
    expect(maps.calls).toHaveLength(before);
  });
});

// B178: spec agent-os/specs/2026-12-15-1948-shared-rate-limits ("Per-route limits move to the shared store").
describe("address lookup limit on the shared store", () => {
  it("Given the address lookup limit (120 per user per minute, shared by lookups, job create and job edit), when it runs on the shared store, then its route tests pass unchanged (two API instances share one count)", async () => {
    const rateLimits = createMemoryRateLimits({ now: () => Date.now() });
    const first = setup(createFakeMapsProvider(), liveAllows(), { rateLimits });
    const second = setup(createFakeMapsProvider(), liveAllows(), { rateLimits });
    for (let i = 0; i < 60; i++) expect((await first.suggest("412 7th")).status).toBe(200);
    for (let i = 0; i < 60; i++) expect((await second.resolve("place-1")).status).not.toBe(429);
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

      for (let i = 0; i < 120; i++) expect((await ask()).status).toBe(200);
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

// Spec: agent-os/specs/2026-12-25-2350-paid-features/b678.md (The routes, A job never stops)
describe("address search asks the check (B678)", () => {
  const takes = (db: ReturnType<typeof createFakeDb>) =>
    db.calls.filter((call) => call.text.includes("billing.take"));

  /** One app whose vendor calls and log lines are kept. */
  function watched(db: ReturnType<typeof createFakeDb>) {
    const vendor = createFakeMapsProvider();
    const asked: string[] = [];
    const maps: typeof vendor = {
      ...vendor,
      suggest: async (input) => {
        asked.push(input.text);
        return vendor.suggest(input);
      },
      resolve: async (input) => {
        asked.push(input.placeId);
        return vendor.resolve(input);
      },
    };
    const lines: string[] = [];
    const errorReporter = createFakeErrorReporter();
    const app = setup(maps, db, {
      logger: createLogger("debug", {}, (line) => lines.push(line)),
      errorReporter,
    });
    const ask = (which: "suggest" | "resolve", token = "olive") =>
      which === "suggest" ? app.suggest("412 7th", token) : app.resolve("fake-412-7th-ave", token);
    return { ...app, ask, asked, lines, errorReporter };
  }

  const both = ["suggest", "resolve"] as const;
  const refusals = [
    ["a business with no address search", "not_in_plan", 403, "feature_off"],
    ["the limit is reached", "limit_reached", 503, "address_search_off"],
    ["the feature is paused", "paused", 503, "address_search_off"],
  ] as const;

  it.each(both.flatMap((which) => refusals.map((one) => [which, ...one] as const)))(
    "Given %s and %s (%s), when it is called by hand, then the answer is %i `%s` and no vendor is called",
    async (which, _name, outcome, status, code) => {
      const { ask, asked } = watched(checkedDb(() => outcome));

      const response = await ask(which);

      expect(response.status).toBe(status);
      expect((await errorOf(response)).code).toBe(code);
      expect(asked).toEqual([]);
    },
  );

  it.each(both)(
    "Given the check fails, when %s is called, then the answer is 503 `maps_unavailable` and no vendor is called",
    async (which) => {
      const { ask, asked } = watched(
        checkedDb(() => {
          throw new Error("connection lost");
        }),
      );

      const response = await ask(which);

      expect(response.status).toBe(503);
      expect((await errorOf(response)).code).toBe("maps_unavailable");
      expect(asked).toEqual([]);
    },
  );

  it.each(both.flatMap((which) => refusals.map(([, outcome]) => [which, outcome] as const)))(
    "Given a refusal of the check (%s, `%s`), when it is logged, then it is no error and the line has no address, token or place",
    async (which, outcome) => {
      const { ask, lines, errorReporter } = watched(checkedDb(() => outcome));

      await ask(which);

      const said = lines
        .map((line) => JSON.parse(line) as { severity: string; message: string; code?: string })
        .filter((line) => !["INFO", "DEBUG"].includes(line.severity));
      expect(new Set(said.map((line) => line.severity))).toEqual(new Set(["WARNING"]));
      // One line says why; the other one is the access line every refused request has.
      expect(said.filter((line) => !/^request /.test(line.message))).toEqual([
        expect.objectContaining({
          code: outcome === "not_in_plan" ? "feature_off" : "address_search_off",
        }),
      ]);
      expect(errorReporter.captured).toEqual([]);
      const logged = lines.join("\n");
      for (const secret of ["412 7th", "7th-ave", TOKEN]) expect(logged).not.toContain(secret);
    },
  );

  it("Given a caller with no right, or over the limit per minute, when they ask, then nothing is counted; each other call asks once, with the session token", async () => {
    const { suggest, resolve, db } = watched(checkedDb(() => "taken"));

    await suggest("412 7th", "ann");
    await resolve("fake-412-7th-ave", "ann");
    await suggest("412 7th", "olive", OTHER_BUSINESS);
    const refused = takes(db).length;
    for (let i = 0; i < 121; i++) await resolve("fake-412-7th-ave");

    expect(refused).toBe(0);
    expect(takes(db)).toHaveLength(120);
    expect(takes(db)[0]).toMatchObject({
      userId: OLIVE,
      params: [BUSINESS, "address_search", TOKEN, 1],
    });
  });

  it("Given a person whose live right was taken away, when they ask, then nothing is counted", async () => {
    let isRefused = true;
    const db = createFakeDb((text) => {
      if (text.includes("billing.take")) return [{ answer: { outcome: "taken" } }];
      if (isRefused) throw dbRefused();
      return [{ check_job_create: null }];
    });
    const { suggest } = watched(db);

    await suggest("412 7th");
    const whileRefused = takes(db).length;
    isRefused = false;
    await suggest("412 7th");

    expect([whileRefused, takes(db).length]).toEqual([0, 1]);
  });

  it("Given business A at its limit, when business B searches, then B gets suggestions", async () => {
    const { suggest, asked } = watched(
      checkedDb((businessId) => (businessId === BUSINESS ? "limit_reached" : "taken")),
    );

    const ofA = await suggest("412 7th");
    const ofB = await suggest("412 7th", "bob", OTHER_BUSINESS);

    expect([ofA.status, ofB.status]).toEqual([503, 200]);
    const { suggestions } = (await ofB.json()) as { suggestions: unknown[] };
    expect(suggestions.length).toBeGreaterThan(0);
    expect(asked).toEqual(["412 7th"]);
  });

  it.each(both)(
    "Given a tech at the limit, when they search in Add a job (%s), then no answer names a plan or a limit",
    async (which) => {
      const answersFor = async (outcome: string) => {
        const response = await watched(checkedDb(() => outcome)).ask(which, "tia");
        const { error } = (await response.json()) as Partial<ApiError>;
        return { status: response.status, code: error?.code, message: error?.message };
      };

      const atLimit = await answersFor("limit_reached");
      const paused = await answersFor("paused");

      expect(atLimit).toMatchObject({ status: 503, code: "address_search_off" });
      // The same words, so no answer tells which.
      expect(paused).toEqual(atLimit);
      expect(atLimit.message).not.toMatch(/limit|plan|month|paused|upgrade/i);
    },
  );

  const austin = { lat: null, lng: null, text: "Austin" };

  it("Given a business with no point yet, when its usual area is looked up, then that search asks the check too, once for both calls", async () => {
    const { suggest, db } = watched(checkedDb(() => "taken", austin));

    const response = await suggest("ave");

    const { suggestions } = (await response.json()) as { suggestions: { placeId: string }[] };
    expect(suggestions[0]?.placeId).toBe("fake-9-oak-ave");
    // Its two calls have one key of their own, so they count as one search.
    const [first, ...area] = takes(db).map((call) => call.params[2]);
    expect(first).toBe(TOKEN);
    expect(area).toHaveLength(2);
    expect(new Set(area).size).toBe(1);
    expect(area[0]).not.toBe(TOKEN);
  });

  it("Given the last search of the month, when an address is typed, then the person's search takes it, and only the order of the list is lost", async () => {
    const counted = new Set<unknown>();
    const oneLeft = (_business: unknown, key: unknown) => {
      if (counted.size === 0) counted.add(key);
      return counted.has(key) ? "taken" : "limit_reached";
    };
    const { suggest, asked } = watched(checkedDb(oneLeft, austin));

    const response = await suggest("ave");

    expect(response.status).toBe(200);
    const { suggestions } = (await response.json()) as { suggestions: unknown[] };
    expect(suggestions).toHaveLength(3);
    expect([...counted]).toEqual([TOKEN]);
    expect(asked).toEqual(["ave"]);
  });
});

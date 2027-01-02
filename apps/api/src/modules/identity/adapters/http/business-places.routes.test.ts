// B295 acceptance on HTTP: the business place search and the Google place on business details,
// through createApp().request() with the fake maps (or the Google adapter on a fake fetch) and a
// fake database. Spec: agent-os/specs/2026-12-20-2025-google-review-link (Search, Save and read,
// Permissions). The real database lines are in identity.routes.db.test.ts.
import { type ApiError, updateBusinessDetails } from "@jovi/shared";
import { describe, expect, it, vi } from "vitest";
import { type AppDeps, createApp } from "../../../../app";
import {
  createFakeMapsProvider,
  createMapsProvider,
  type MapsProvider,
} from "../../../../integrations/maps";
import { loadConfig } from "../../../../platform/config";
import { createFakeDb, dbRefused } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import type { LogFields, Logger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const TOKEN = "0193b6a0-7c00-7000-8000-0000000000aa";
/** A request id that holds "403", as a random one sometimes does. */
const ID_WITH_403 = "0193b6a0-7c00-4403-8000-0000000000ab";

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["business.manage", "job.create"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept"] } },
};

const bright = {
  placeId: "ChIJbright-1",
  name: "Bright Home Services",
  address: "1910 Greenville Ave, Dallas, TX",
};
const brightRow = { place_id: bright.placeId, name: bright.name, address: bright.address };

function captureLogger() {
  const lines: { level: string; message: string; fields: LogFields | undefined }[] = [];
  const make = (bound: LogFields): Logger => {
    const at =
      (level: string) =>
      (message: string, fields?: LogFields): void => {
        lines.push({ level, message, fields: { ...bound, ...fields } });
      };
    return {
      debug: at("debug"),
      info: at("info"),
      warn: at("warn"),
      error: at("error"),
      fatal: at("fatal"),
      child: (fields) => make({ ...bound, ...fields }),
    };
  };
  return { logger: make({}), lines };
}

/** The check of a paid feature (B678). */
function checkAnswer(text: string, take: () => string) {
  if (text.includes("billing.take")) return [{ answer: { outcome: take() } }];
  if (text.includes("billing.give_back")) return [{ answer: { outcome: "given_back" } }];
  return undefined;
}

/** A database that answers like identity.business_details, identity.update_business and the
 * live job.create and business.manage checks; it keeps the saved Google place. `take`: what the
 * check of the paid feature answers (B678). */
function fakeDb(take: () => string = () => "taken") {
  const state: { googlePlace: typeof brightRow | null } = { googlePlace: null };
  const row = () => ({
    id: BUSINESS,
    name: "Bright Home Services",
    phone: null,
    address: null,
    time_zone: "America/Chicago",
    google_place: state.googlePlace,
    settle_up_weekday: 5,
    tech_shares_tax: false,
    trade: null,
    works_alone: null,
  });
  return createFakeDb((text, params) => {
    if (text.includes("check_job_create")) return [{ check_job_create: null }];
    if (text.includes("check_business_manage")) return [{ check_business_manage: null }];
    const counted = checkAnswer(text, take);
    if (counted) return counted;
    if (text.includes("update_business")) {
      // $8 is the place as JSON text, $9 clears it; neither keeps it (like the database).
      if (typeof params[7] === "string") state.googlePlace = JSON.parse(params[7]);
      else if (params[8] === true) state.googlePlace = null;
      return [{ answer: { outcome: "updated", business: row() } }];
    }
    return [{ answer: { outcome: "found", business: row() } }];
  });
}

/** The Google adapter on a fake fetch that answers `status`, or throws when it is an Error. */
function googleAnswering(outcome: number | Error) {
  const fetch = vi.fn(async () => {
    if (outcome instanceof Error) throw outcome;
    return new Response(JSON.stringify({ error: { message: "vendor body" } }), {
      status: outcome,
    });
  });
  const config = loadConfig({
    TRUSTED_PROXY_COUNT: "1",
    LIMITS_HMAC_SECRET: "l".repeat(32),
    RESERVED_NAMES_HMAC_SECRET: "r".repeat(32),
    GOOGLE_MAPS_API_KEY: "test-key-never-real-123",
  });
  return {
    maps: createMapsProvider(config, { fetch: fetch as unknown as typeof globalThis.fetch }),
    fetch,
  };
}

function setup(maps: MapsProvider = createFakeMapsProvider(), deps: Partial<AppDeps> = {}) {
  const { logger, lines } = captureLogger();
  const db = fakeDb();
  const app = createApp({
    logger,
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
  const post = (path: string, payload: unknown, token: string | null, requestId?: string) =>
    app.request(path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(requestId ? { "x-request-id": requestId } : {}),
      },
      body: JSON.stringify(payload),
    });
  const search = (
    text: string,
    token: string | null = "olive",
    businessId = BUSINESS,
    requestId?: string,
  ) =>
    post(
      `/v1/businesses/${businessId}/google-places/suggest`,
      { text, sessionToken: TOKEN },
      token,
      requestId,
    );
  const addressSearch = (text: string) =>
    post("/v1/addresses/suggest", { businessId: BUSINESS, text, sessionToken: TOKEN }, "olive");
  const patch = (body: unknown, token = "olive", businessId = BUSINESS) =>
    app.request(`/v1/businesses/${businessId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  return { search, addressSearch, patch, db, lines };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;
const updates = (db: ReturnType<typeof fakeDb>) =>
  db.calls.filter((call) => call.text.includes("update_business"));
/** Log lines with a `reason` field: the maps failure lines. */
const reasonLines = (lines: ReturnType<typeof captureLogger>["lines"]) =>
  lines.filter((line) => line.fields?.reason !== undefined);

describe("POST /v1/businesses/{businessId}/google-places/suggest", () => {
  it('Given an owner, when they search "Bright Home" for their business, then they get at most 5 suggestions, each with placeId, name and address', async () => {
    const maps = createFakeMapsProvider();
    const { search } = setup(maps);

    const response = await search("Bright Home");

    expect(response.status).toBe(200);
    const body = (await response.json()) as { suggestions: Record<string, unknown>[] };
    expect(body.suggestions.length).toBeGreaterThan(0);
    expect(body.suggestions.length).toBeLessThanOrEqual(5);
    for (const suggestion of body.suggestions) {
      expect(Object.keys(suggestion).sort()).toEqual(["address", "name", "placeId"]);
      expect(String(suggestion.name)).toContain("Bright Home");
    }
    expect(maps.calls).toEqual([
      expect.objectContaining({ text: "Bright Home", sessionToken: TOKEN, kind: "business" }),
    ]);
  });

  it("Given text shorter than 3 characters after trimming, when the owner searches, then they get 400 validation_failed and Places is not called", async () => {
    const maps = createFakeMapsProvider();
    const { search } = setup(maps);

    const response = await search("  ab  ");

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(maps.calls).toEqual([]);
  });

  it("Given Places answers 403, when the owner searches, then they get 503 maps_unavailable and an error is logged with reason not_allowed only", async () => {
    const { maps, fetch } = googleAnswering(403);
    const { search, lines } = setup(maps);

    const response = await search("Bright Home", "olive", BUSINESS, ID_WITH_403);

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(503);
    expect((await errorOf(response)).code).toBe("maps_unavailable");
    const failures = reasonLines(lines);
    expect(failures).toHaveLength(1);
    expect(failures[0]?.level).toBe("error");
    expect(failures[0]?.fields?.reason).toBe("not_allowed");
    // The id may hold "403" by chance, so check it on its own and the rest without it.
    const { requestId, ...otherFields } = failures[0]?.fields ?? {};
    expect(requestId).toBe(ID_WITH_403);
    expect(JSON.stringify({ ...failures[0], fields: otherFields })).not.toMatch(
      /Bright Home|vendor body|test-key|403/,
    );
  });

  it("Given Places is down, when the owner searches, then they get 503 maps_unavailable and a warning is logged with reason unavailable only", async () => {
    const { maps } = googleAnswering(new Error("socket hang up"));
    const { search, lines } = setup(maps);

    const response = await search("Bright Home");

    expect(response.status).toBe(503);
    expect((await errorOf(response)).code).toBe("maps_unavailable");
    const failures = reasonLines(lines);
    expect(failures).toHaveLength(1);
    expect(failures[0]?.level).toBe("warn");
    expect(failures[0]?.fields?.reason).toBe("unavailable");
    expect(JSON.stringify(failures)).not.toMatch(/Bright Home|socket hang up/);
  });

  it("Given a caller who used 120 Places calls this minute (address search included), when they search for the business, then they get 429 rate_limited and Places is not called", async () => {
    const maps = createFakeMapsProvider();
    const { search, addressSearch } = setup(maps);
    for (let i = 0; i < 60; i++) expect((await addressSearch("412 7th")).status).toBe(200);
    for (let i = 0; i < 60; i++) expect((await search("Bright Home")).status).toBe(200);
    const before = maps.calls.length;

    const response = await search("Bright Home");

    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("rate_limited");
    expect(maps.calls).toHaveLength(before);
  });

  it("Given any search, when it is logged, then the log holds no typed text, Place ID, name or address", async () => {
    const maps = createFakeMapsProvider();
    const found = await maps.suggest({
      text: "Bright Home",
      sessionToken: TOKEN,
      kind: "business",
    });
    const ok = setup(maps);
    const down = setup(googleAnswering(403).maps);

    await ok.search("Bright Home Dallas");
    await down.search("Bright Home Dallas");

    const logged = JSON.stringify([...ok.lines, ...down.lines]);
    expect(found.length).toBeGreaterThan(0);
    expect(logged).not.toContain("Bright Home");
    expect(logged).not.toContain(TOKEN);
    for (const place of found) {
      expect(logged).not.toContain(place.placeId);
      expect(logged).not.toContain(place.mainText);
      if (place.secondaryText) expect(logged).not.toContain(place.secondaryText);
    }
  });
});

describe("PATCH /v1/businesses/{businessId} googlePlace", () => {
  it("Given a body with only googlePlace, when the owner saves it, then it is accepted as a field to change", async () => {
    const { patch, db } = setup();

    const saved = await patch({ googlePlace: bright });
    const cleared = await patch({ googlePlace: null });

    expect([saved.status, cleared.status]).toEqual([200, 200]);
    expect(updates(db).map((call) => call.params.slice(7, 9))).toEqual([
      [JSON.stringify(brightRow), false],
      [null, true],
    ]);
  });

  it.each([
    ["a character outside A-Z, a-z, 0-9, _ and -", "ChIJ bright/1"],
    ["longer than 255", "a".repeat(256)],
  ])(
    "Given a placeId with %s, when the owner saves it, then they get 400 validation_failed and nothing is saved",
    async (_case, placeId) => {
      const { patch, db } = setup();

      const response = await patch({
        name: "Bright Home Services",
        googlePlace: { ...bright, placeId },
      });

      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
      expect(updates(db)).toEqual([]);
    },
  );

  it.each([
    ["a blank name", { name: "   " }],
    ["a name longer than 200", { name: "n".repeat(201) }],
    ["an address longer than 300", { address: "a".repeat(301) }],
  ])(
    "Given %s (a name blank or longer than 200, or an address longer than 300), when the owner saves it, then they get 400 validation_failed",
    async (_case, part) => {
      const { patch, db } = setup();

      const response = await patch({ googlePlace: { ...bright, ...part } });

      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
      expect(updates(db)).toEqual([]);
    },
  );

  it("Given an owner, when they save googlePlace {placeId, name, address}, then the answer shows it", async () => {
    const { patch } = setup();

    const response = await patch({ googlePlace: bright });

    expect(response.status).toBe(200);
    expect(
      ((await response.json()) as { business: { googlePlace: unknown } }).business.googlePlace,
    ).toEqual(bright);
  });
});

describe("Google review link permissions", () => {
  it("Given a tech (no business.manage), when they search business places, then they get 403 permission_denied and Places is not called", async () => {
    const maps = createFakeMapsProvider();
    const { search } = setup(maps);

    const response = await search("Bright Home", "ann");

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(maps.calls).toEqual([]);
  });

  it("Given a token that still says business.manage but the live check says no (a disabled owner), when they search business places, then they get 403 permission_denied and Places is not called", async () => {
    const maps = createFakeMapsProvider();
    const refused = createFakeDb(() => {
      throw dbRefused();
    });
    const { search } = setup(maps, { db: refused });

    const response = await search("Bright Home");

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(maps.calls).toEqual([]);
    expect(refused.calls).toEqual([
      { userId: OLIVE, text: "select identity.check_business_manage($1)", params: [BUSINESS] },
    ]);
  });

  it("Given a tech, when they save googlePlace, then they get 403 permission_denied", async () => {
    const { patch, db } = setup();

    const response = await patch({ googlePlace: bright }, "ann");

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(updates(db)).toEqual([]);
  });

  it("Given the owner of business A, when they search or save for business B, then they get 404 not_found, Places is not called and B is unchanged", async () => {
    const maps = createFakeMapsProvider();
    const { search, patch, db } = setup(maps);

    const searched = await search("Bright Home", "olive", OTHER_BUSINESS);
    const saved = await patch({ googlePlace: bright }, "olive", OTHER_BUSINESS);

    expect([searched.status, saved.status]).toEqual([404, 404]);
    expect([(await errorOf(searched)).code, (await errorOf(saved)).code]).toEqual([
      "not_found",
      "not_found",
    ]);
    expect(maps.calls).toEqual([]);
    expect(updates(db)).toEqual([]);
  });

  it("Given a signed-out caller, when they search business places, then they get 401", async () => {
    const maps = createFakeMapsProvider();
    const { search } = setup(maps);

    const response = await search("Bright Home", null);

    expect(response.status).toBe(401);
    expect(maps.calls).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-24-0911-odd-characters-last (B595).
describe("odd characters in Google's places (B595)", () => {
  it("Given a Google answer whose name or address has an emoji where it is cut, when places are suggested, then the contract accepts each as an input; one with no name left is not offered", async () => {
    const found = (placeId: string, mainText: string, secondaryText: string) => ({
      placeId,
      mainText,
      secondaryText,
    });
    const maps: MapsProvider = {
      ...createFakeMapsProvider(),
      suggest: async () => [
        found("cut", `${"n".repeat(199)}😀`, `${"a".repeat(299)}😀`),
        found("odd", "Key\tPro", "1 Main\u0007St"),
        found("none", "\u0007\ud83d", "2 Main St"),
      ],
    };

    const response = await setup(maps).search("key");

    const { suggestions } = (await response.json()) as { suggestions: unknown[] };
    expect(suggestions).toEqual([
      { placeId: "cut", name: "n".repeat(199), address: "a".repeat(299) },
      { placeId: "odd", name: "Key Pro", address: "1 Main St" },
    ]);
    const accepted = suggestions.map(
      (googlePlace) => updateBusinessDetails.body.safeParse({ googlePlace }).success,
    );
    expect(accepted).toEqual([true, true]);
  });
});

// Spec: agent-os/specs/2026-12-25-2350-paid-features/b678.md (The routes)
describe("the Google business search asks the check (B678)", () => {
  const takes = (db: ReturnType<typeof fakeDb>) =>
    db.calls.filter((call) => call.text.includes("billing.take"));

  it.each([
    ["a business with no address search", "not_in_plan", 403, "feature_off"],
    ["the limit is reached", "limit_reached", 503, "address_search_off"],
    ["the feature is paused", "paused", 503, "address_search_off"],
  ])(
    "Given %s (%s), when the Google business search is called by hand, then the answer is %i `%s`, no vendor is called, and what is logged is no error and has no text or token",
    async (_name, outcome, status, code) => {
      const maps = createFakeMapsProvider();
      const db = fakeDb(() => outcome);
      const errorReporter = createFakeErrorReporter();
      const { search, lines } = setup(maps, { db, errorReporter });

      const response = await search("Bright Home");

      expect(response.status).toBe(status);
      expect((await errorOf(response)).code).toBe(code);
      expect(maps.calls).toEqual([]);
      expect(errorReporter.captured).toEqual([]);
      expect(lines.filter((line) => ["error", "fatal"].includes(line.level))).toEqual([]);
      // One line says why; the other one is the access line every refused request has.
      const warned = lines.filter((line) => line.level === "warn");
      expect(
        warned.filter((line) => !/^request /.test(line.message)).map((line) => line.fields?.code),
      ).toEqual([code]);
      expect(JSON.stringify(lines)).not.toMatch(new RegExp(`Bright Home|${TOKEN}`));
    },
  );

  it("Given the check fails, when the Google business search is called, then the answer is 503 `maps_unavailable` and no vendor is called", async () => {
    const maps = createFakeMapsProvider();
    const db = fakeDb(() => {
      throw new Error("connection lost");
    });
    const { search } = setup(maps, { db });

    const response = await search("Bright Home");

    expect(response.status).toBe(503);
    expect((await errorOf(response)).code).toBe("maps_unavailable");
    expect(maps.calls).toEqual([]);
  });

  it("Given a caller with no right, or over the limit per minute, when they ask, then nothing is counted; an owner's search is counted once, with the session token", async () => {
    const { search, db } = setup();

    await search("Bright Home", "ann");
    await search("Bright Home", "olive", OTHER_BUSINESS);
    const refused = takes(db).length;
    for (let i = 0; i < 121; i++) await search("Bright Home");

    expect(refused).toBe(0);
    expect(takes(db)).toHaveLength(120);
    expect(takes(db)[0]).toMatchObject({
      userId: OLIVE,
      params: [BUSINESS, "address_search", TOKEN, 1],
    });
  });
});

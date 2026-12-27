// Spec: agent-os/specs/2026-12-25-2350-paid-features/b678.md (Counting the calls)
// Assumed: createCountedMaps({ maps, uses, logger }) comes from the door; suggest and resolve take
// `by` first. The vendor is the real Google adapter on a fake fetch, so each status is a real one.
import { describe, expect, it, vi } from "vitest";
import { loadConfig } from "../../platform/config";
import { createFakeDb } from "../../platform/db";
import { outsideTransaction, VendorCallInTransaction } from "../../platform/outside-transaction";
import {
  createCountedMaps,
  createFakeMapsProvider,
  createMapsProvider,
  MapsUnavailable,
  type PlaceKind,
} from "./index";

const BY = {
  userId: "0193b6a0-7c00-7000-8000-0000000000a0",
  businessId: "0193b6a0-7c00-7000-8000-00000000000a",
};
const TOKEN = "0193b6a0-7c00-7000-8000-0000000000aa";
const TYPED = "412 7th";
const PLACE = "fake-412-7th-ave";
const USE = {
  businessId: BY.businessId,
  feature: "address_search",
  key: TOKEN,
  as: { userId: BY.userId },
};
const config = loadConfig({
  TRUSTED_PROXY_COUNT: "1",
  LIMITS_HMAC_SECRET: "l".repeat(32),
  RESERVED_NAMES_HMAC_SECRET: "r".repeat(32),
  GOOGLE_MAPS_API_KEY: "test-key-never-real-123",
});

type Outcome = "taken" | "not_in_plan" | "limit_reached" | "paused";
type Google = () => Response | Error;

const answers =
  (status: number, body: unknown = {}) =>
  () =>
    new Response(typeof body === "string" ? body : JSON.stringify(body), { status });

/** The counted port on a Google that answers `google`; `steps` holds what was asked, in order. */
function setup({
  google = answers(200),
  outcome = "taken" as Outcome,
  timeZoneOf = async () => "America/Chicago",
}: Partial<{
  timeZoneOf: () => Promise<string | null>;
  google: Google;
  outcome: Outcome;
}> = {}) {
  const steps: string[] = [];
  const lines: { level: string; text: string }[] = [];
  const at = (level: string) => (message: string, fields?: object) =>
    void lines.push({ level, text: JSON.stringify({ message, ...fields }) });
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => {
    steps.push("google");
    const answer = google();
    if (answer instanceof Error) throw answer;
    return answer;
  });
  const uses = {
    take: vi.fn(async (_use: unknown): Promise<Outcome> => {
      steps.push("take");
      return outcome;
    }),
    giveBack: vi.fn(async (_use: unknown): Promise<"given_back" | "nothing"> => {
      steps.push("giveBack");
      return "given_back";
    }),
  };
  const maps = createCountedMaps({
    maps: createMapsProvider(config, { fetch: fetch as unknown as typeof globalThis.fetch }),
    uses,
    timeZoneOf,
    logger: { warn: at("warn"), error: at("error") },
  });
  const calls = {
    suggest: (kind?: PlaceKind) => maps.suggest(BY, { text: TYPED, sessionToken: TOKEN, kind }),
    resolve: () => maps.resolve(BY, { placeId: PLACE, sessionToken: TOKEN }),
  };
  /** The countries Google was asked for. */
  const countries = () => JSON.parse(String(fetch.mock.calls[0]?.[1]?.body)).includedRegionCodes;
  return { calls, uses, steps, lines, countries };
}

async function failureOf(run: () => Promise<unknown>): Promise<MapsUnavailable> {
  const failure = await run().then(
    () => undefined,
    (error: unknown) => error,
  );
  expect(failure).toBeInstanceOf(MapsUnavailable);
  return failure as MapsUnavailable;
}

/** An error whose message must never be logged, with a code that may be. */
const lostDatabase = () =>
  Object.assign(new Error(`connection lost near ${TYPED}`), { code: "ECONNRESET" });

/** The one line of this level: a code, and nothing of the search. */
function expectOnlyACode(lines: { level: string; text: string }[], level: string) {
  expect(lines.map((line) => line.level)).toEqual([level]);
  expect(lines[0]?.text).toContain("ECONNRESET");
  for (const secret of ["connection lost", TYPED, TOKEN, PLACE]) {
    expect(lines[0]?.text).not.toContain(secret);
  }
}

const both = ["suggest", "resolve"] as const;
const everyCallOn = <T extends readonly unknown[]>(cases: readonly T[]) =>
  both.flatMap((call) => cases.map((one) => [call, ...one] as const));

const found = {
  suggestions: [],
  formattedAddress: "412 7th Ave, Brooklyn, NY 11215, USA",
  location: { latitude: 40.6635, longitude: -73.9826 },
};

describe("counted maps", () => {
  it.each(both)(
    "Given a %s, when it runs, then the check is asked first, with the session token as the key and the person as the caller",
    async (call) => {
      const { calls, uses, steps } = setup({ google: answers(200, found) });

      await calls[call]();

      expect(steps).toEqual(["take", "google"]);
      expect(uses.take.mock.calls).toEqual([[USE]]);
    },
  );

  it.each(
    everyCallOn([
      ["limit_reached", "search_off"],
      ["paused", "search_off"],
      ["not_in_plan", "not_in_plan"],
    ] as const),
  )(
    "Given a %s and the check says `%s`, when an address is asked, then no Google call is made and the reason is %s",
    async (call, outcome, reason) => {
      const { calls, steps, lines } = setup({ outcome });

      const failure = await failureOf(calls[call]);

      expect(failure.reason).toBe(reason);
      expect(steps).toEqual(["take"]);
      expect(lines).toEqual([]);
    },
  );

  it.each(
    everyCallOn([
      [401, "not_allowed"],
      [403, "not_allowed"],
      [409, "unavailable"],
      [429, "unavailable"],
    ] as const),
  )(
    "Given a %s the vendor refused with a 4xx (%i), when it ends, then the use is given back once and the error stays the same (%s)",
    async (call, status, reason) => {
      const { calls, uses, steps } = setup({ google: answers(status) });

      const failure = await failureOf(calls[call]);

      expect({ reason: failure.reason, status: failure.status }).toEqual({ reason, status });
      expect(steps).toEqual(["take", "google", "giveBack"]);
      expect(uses.giveBack.mock.calls).toEqual([[USE]]);
    },
  );

  it.each([
    [404, {}],
    [400, { error: { status: "INVALID_ARGUMENT" } }],
  ])(
    "Given a resolve of a place Google does not know (%i), when it ends, then the use is given back and the answer is null",
    async (status, body) => {
      const { calls, uses } = setup({ google: answers(status, body) });

      const place = await calls.resolve();

      expect(place).toBeNull();
      expect(uses.giveBack.mock.calls).toEqual([[USE]]);
    },
  );

  it.each(
    everyCallOn([
      ["a time out", () => new DOMException("too slow", "TimeoutError")],
      ["no answer", () => new TypeError("fetch failed")],
      ["a 408", answers(408)],
      ["a 500", answers(500)],
      ["a 503", answers(503)],
      ["a broken 200", answers(200, "<html>")],
    ] as [string, Google][]),
  )(
    "Given a %s with %s, when the call ends, then it stays counted",
    async (call, _name, google) => {
      const { calls, uses } = setup({ google });

      const failure = await failureOf(calls[call]);

      expect(failure.reason).toBe("unavailable");
      expect(uses.take).toHaveBeenCalledTimes(1);
      expect(uses.giveBack).not.toHaveBeenCalled();
    },
  );

  it.each(both)(
    "Given the check fails, when an address is asked (%s), then the answer is `unavailable`, no Google call is made and one error line has only a code",
    async (call) => {
      const { calls, uses, steps, lines } = setup();
      uses.take.mockRejectedValueOnce(lostDatabase());

      const failure = await failureOf(calls[call]);

      expect(failure.reason).toBe("unavailable");
      expect(steps).toEqual([]);
      expectOnlyACode(lines, "error");
    },
  );

  it("Given the give back fails, when the call ends, then the vendor's answer is the same and one warn line has only a code", async () => {
    const refused = setup({ google: answers(429) });
    const unknown = setup({ google: answers(404) });
    refused.uses.giveBack.mockRejectedValueOnce(lostDatabase());
    unknown.uses.giveBack.mockRejectedValueOnce(lostDatabase());

    const failure = await failureOf(refused.calls.suggest);
    const place = await unknown.calls.resolve();

    expect(failure.status).toBe(429);
    expect(place).toBeNull();
    expectOnlyACode(refused.lines, "warn");
    expectOnlyACode(unknown.lines, "warn");
  });

  it.each(both)(
    "Given a %s inside a transaction, when it is asked, then it is refused, not answered as `unavailable`",
    async (call) => {
      const vendor = createFakeMapsProvider();
      const take = vi.fn(async () => "taken" as const);
      // Wrapped as app.ts wraps it; app.test.ts checks the app's own wiring (B175).
      const counted = outsideTransaction(
        "maps",
        createCountedMaps({
          maps: vendor,
          uses: { take, giveBack: async () => "nothing" as const },
          timeZoneOf: async () => null,
          logger: { warn: vi.fn(), error: vi.fn() },
        }),
      );
      const ask = async () =>
        call === "suggest"
          ? counted.suggest(BY, { text: TYPED, sessionToken: TOKEN })
          : counted.resolve(BY, { placeId: PLACE, sessionToken: TOKEN });

      const refused = await createFakeDb(() => [])
        .asSystem(ask)
        .then(
          () => undefined,
          (error: unknown) => error,
        );

      expect(refused).toBeInstanceOf(VendorCallInTransaction);
      expect(take).not.toHaveBeenCalled();
      expect(vendor.calls).toEqual([]);
    },
  );
});

// Spec: agent-os/specs/2026-12-27-1830-addresses-by-country (B884)
describe("the country an address is looked for in", () => {
  it.each([
    ["America/New_York", ["us"]],
    ["Pacific/Honolulu", ["us"]],
    ["Asia/Jerusalem", ["il"]],
    ["Asia/Tel_Aviv", ["il"]],
    ["Europe/London", ["us"]],
    [null, ["us"]],
  ])("Given a business in %s, then Google is asked for places in %j only", async (zone, wanted) => {
    const { calls, countries } = setup({ timeZoneOf: async () => zone });

    await calls.suggest();

    expect(countries()).toEqual(wanted);
  });

  it("Given a business in Israel searches its own Google place, then it is Israel too", async () => {
    const { calls, countries } = setup({ timeZoneOf: async () => "Asia/Jerusalem" });

    await calls.suggest("business");

    expect(countries()).toEqual(["il"]);
  });

  it("Given the time zone can't be read, then US addresses still come, and a log line says so without the text", async () => {
    const { calls, countries, lines } = setup({
      timeZoneOf: () => Promise.reject(new Error(`no answer for ${TYPED}`)),
    });

    await calls.suggest();

    expect(countries()).toEqual(["us"]);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.text).not.toContain(TYPED);
  });
});

// Spec: agent-os/specs/2026-12-15-0156-address-autocomplete (Maps port and picker, Google adapter)
import { describe, expect, it, vi } from "vitest";
import { loadConfig } from "../../platform/config";
import { createFakeMapsProvider, createMapsProvider, MapsUnavailable } from "./index";

const required = {
  TRUSTED_PROXY_COUNT: "1",
  LIMITS_HMAC_SECRET: "l".repeat(32),
  RESERVED_NAMES_HMAC_SECRET: "r".repeat(32),
};
const KEY = "test-key-never-real-123";
const TOKEN = "0193b6a0-7c00-7000-8000-0000000000aa";
const withKey = loadConfig({ ...required, GOOGLE_MAPS_API_KEY: KEY });

type FetchFn = typeof fetch;

function answer(status: number, body: unknown = {}) {
  return new Response(JSON.stringify(body), { status });
}

/** A fetch that answers once with the given response and records the call. */
function fetchAnswering(response: Response | Error) {
  const fn = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => {
    if (response instanceof Error) throw response;
    return response;
  });
  return { fn, fetch: fn as unknown as FetchFn };
}

const prediction = (placeId: string, main: string, secondary?: string) => ({
  placePrediction: {
    placeId,
    structuredFormat: {
      mainText: { text: main },
      ...(secondary === undefined ? {} : { secondaryText: { text: secondary } }),
    },
  },
});

async function failureOf(run: () => Promise<unknown>): Promise<MapsUnavailable> {
  try {
    await run();
  } catch (error) {
    expect(error).toBeInstanceOf(MapsUnavailable);
    return error as MapsUnavailable;
  }
  throw new Error("expected MapsUnavailable");
}

describe("maps provider picker", () => {
  it("Given no GOOGLE_MAPS_API_KEY, when createMapsProvider is used, then it gives the fake provider", async () => {
    const net = fetchAnswering(answer(500));
    const maps = createMapsProvider(loadConfig(required), { fetch: net.fetch });

    const found = await maps.suggest({ text: "7th ave", sessionToken: TOKEN });

    expect(found.length).toBeGreaterThan(0);
    expect(net.fn).not.toHaveBeenCalled();
  });

  it("Given GOOGLE_MAPS_API_KEY set and an injected fetch, when createMapsProvider is used, then calls go through that fetch with the key in X-Goog-Api-Key", async () => {
    const net = fetchAnswering(answer(200, { suggestions: [] }));
    const maps = createMapsProvider(withKey, { fetch: net.fetch });

    await maps.suggest({ text: "7th ave", sessionToken: TOKEN });

    const init = net.fn.mock.calls[0]?.[1];
    expect(new Headers(init?.headers).get("X-Goog-Api-Key")).toBe(KEY);
  });
});

describe("fake maps provider", () => {
  it('Given the fake provider, when "7th ave" is suggested, then it answers the fixed addresses that contain those words and records the call', async () => {
    const maps = createFakeMapsProvider();

    const found = await maps.suggest({ text: "7th ave", sessionToken: TOKEN });

    expect(found.length).toBeGreaterThan(0);
    for (const item of found) {
      expect(`${item.mainText} ${item.secondaryText ?? ""}`.toLowerCase()).toContain("7th ave");
    }
    expect(maps.calls).toHaveLength(1);
    expect(maps.calls[0]).toMatchObject({ text: "7th ave", sessionToken: TOKEN });
  });

  it("Given the fake provider, when a fake suggestion's placeId is resolved, then it answers its text, lat and lng; an unknown placeId answers null", async () => {
    const maps = createFakeMapsProvider();
    const [first] = await maps.suggest({ text: "7th ave", sessionToken: TOKEN });

    const known = await maps.resolve({ placeId: first?.placeId ?? "", sessionToken: TOKEN });
    const unknown = await maps.resolve({ placeId: "nope", sessionToken: TOKEN });

    expect(known).toEqual({
      text: expect.stringContaining("7th"),
      lat: expect.any(Number),
      lng: expect.any(Number),
      city: expect.any(String),
      postalCode: expect.any(String),
    });
    expect(unknown).toBeNull();
  });
  it("Given the fake adapter, when an address is resolved, then it answers a city and a ZIP", async () => {
    const maps = createFakeMapsProvider();

    const place = await maps.resolve({ placeId: "fake-412-7th-ave", sessionToken: TOKEN });

    expect(place).toMatchObject({ city: "Brooklyn", postalCode: "11215" });
  });
});

describe("google maps adapter (fake fetch)", () => {
  it('Given text and a session token, when suggest runs, then it POSTs https://places.googleapis.com/v1/places:autocomplete with input, sessionToken and includedRegionCodes ["us", "il"]', async () => {
    const net = fetchAnswering(answer(200, { suggestions: [] }));
    const maps = createMapsProvider(withKey, { fetch: net.fetch });

    await maps.suggest({ text: "412 7th", sessionToken: TOKEN });

    const [url, init] = net.fn.mock.calls[0] ?? [];
    expect(String(url)).toBe("https://places.googleapis.com/v1/places:autocomplete");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      input: "412 7th",
      sessionToken: TOKEN,
      includedRegionCodes: ["us", "il"],
    });
  });

  it("Given Google answers place predictions, when suggest runs, then it answers placeId, mainText and secondaryText for at most 5, and drops query predictions", async () => {
    const many = Array.from({ length: 7 }, (_, i) =>
      prediction(`p${i}`, `${i} 7th Ave`, "Brooklyn, NY"),
    );
    const net = fetchAnswering(
      answer(200, {
        suggestions: [{ queryPrediction: { text: { text: "7th ave pizza" } } }, ...many],
      }),
    );
    const maps = createMapsProvider(withKey, { fetch: net.fetch });

    const found = await maps.suggest({ text: "7th", sessionToken: TOKEN });

    expect(found).toHaveLength(5);
    expect(found[0]).toEqual({
      placeId: "p0",
      mainText: "0 7th Ave",
      secondaryText: "Brooklyn, NY",
    });
  });

  // Spec: agent-os/specs/2026-12-25-2100-closed-early-near-addresses (B626)
  it("Given a point to be near, then Google is asked around it; its first answer stays first, then those within 50 km, then the rest, each in Google's order", async () => {
    const at = (id: string, distanceMeters?: number) => ({
      placePrediction: { ...prediction(id, id).placePrediction, distanceMeters },
    });
    const net = fetchAnswering(
      answer(200, {
        suggestions: [
          at("best", 90_000),
          at("far", 900_000),
          at("unknown"),
          at("near", 49_000),
          at("nearer", 1_200),
        ],
      }),
    );
    const maps = createMapsProvider(withKey, { fetch: net.fetch });

    const found = await maps.suggest({
      text: "elm st",
      sessionToken: TOKEN,
      near: { lat: 30.26, lng: -97.74 },
    });

    const center = { latitude: 30.26, longitude: -97.74 };
    expect(JSON.parse(String(net.fn.mock.calls[0]?.[1]?.body))).toMatchObject({
      origin: center,
      locationBias: { circle: { center, radius: 50_000 } },
    });
    expect(found.map((one) => one.placeId)).toEqual(["best", "near", "nearer", "far", "unknown"]);
  });

  it("Given a street with no house number, then the row says so; a whole address does not (B991)", async () => {
    const typed = (id: string, types: string[]) => ({
      placePrediction: { ...prediction(id, id).placePrediction, types },
    });
    const suggestions = [typed("street", ["route", "geocode"]), typed("house", ["premise"])];
    const net = fetchAnswering(answer(200, { suggestions }));

    const found = await createMapsProvider(withKey, { fetch: net.fetch }).suggest({
      text: "7th ave",
      sessionToken: TOKEN,
    });

    expect(found.map(({ isStreet }) => isStreet)).toEqual([true, undefined]);
  });

  // Spec: agent-os/specs/2027-01-01-2000-better-address-suggestions (B991)
  it("Given Hebrew letters, then Google is asked for Hebrew; else for no language, which is English; a pick is read in the language sent", async () => {
    const net = { fn: vi.fn(async (..._: [string, RequestInit?]) => answer(200, {})) };
    const maps = createMapsProvider(withKey, { fetch: net.fn as unknown as FetchFn });
    await maps.suggest({ text: "הרצל 12", sessionToken: TOKEN });
    await maps.suggest({ text: "412 7th", sessionToken: TOKEN });
    await maps.resolve({ placeId: "abc", sessionToken: TOKEN, language: "he" }).catch(() => null);

    const [hebrew, english, pick] = net.fn.mock.calls;
    const languageOf = (call: typeof hebrew) => JSON.parse(String(call?.[1]?.body)).languageCode;
    expect([languageOf(hebrew), languageOf(english)]).toEqual(["iw", undefined]);
    expect(String(pick?.[0])).toContain("languageCode=iw");
  });

  it("Given a prediction with no secondary text, when suggest runs, then secondaryText is null", async () => {
    const net = fetchAnswering(answer(200, { suggestions: [prediction("p1", "Penn Station")] }));
    const maps = createMapsProvider(withKey, { fetch: net.fetch });

    const found = await maps.suggest({ text: "penn", sessionToken: TOKEN });

    expect(found[0]?.secondaryText).toBeNull();
  });

  it("Given a placeId, when resolve runs, then it GETs places/<placeId> with the session token and field mask formattedAddress,location,addressComponents, and answers text, lat and lng", async () => {
    const net = fetchAnswering(
      answer(200, {
        formattedAddress: "412 7th Ave, Brooklyn, NY 11215, USA",
        location: { latitude: 40.66, longitude: -73.98 },
      }),
    );
    const maps = createMapsProvider(withKey, { fetch: net.fetch });

    const place = await maps.resolve({ placeId: "abc_1-x", sessionToken: TOKEN });

    const [url, init] = net.fn.mock.calls[0] ?? [];
    expect(String(url)).toBe(
      `https://places.googleapis.com/v1/places/abc_1-x?sessionToken=${TOKEN}`,
    );
    expect(init?.method ?? "GET").toBe("GET");
    expect(new Headers(init?.headers).get("X-Goog-FieldMask")).toBe(
      "formattedAddress,location,addressComponents",
    );
    expect(place).toMatchObject({
      text: "412 7th Ave, Brooklyn, NY 11215, USA",
      lat: 40.66,
      lng: -73.98,
    });
  });

  it("Given Google answers 404 for the place, when resolve runs, then it answers null", async () => {
    const net = fetchAnswering(answer(404, { error: { status: "NOT_FOUND" } }));
    const maps = createMapsProvider(withKey, { fetch: net.fetch });

    const place = await maps.resolve({ placeId: "gone", sessionToken: TOKEN });

    expect(place).toBeNull();
  });

  it("Given Google answers 403, when a call runs, then it throws MapsUnavailable with reason not_allowed", async () => {
    const net = fetchAnswering(answer(403));
    const maps = createMapsProvider(withKey, { fetch: net.fetch });

    const error = await failureOf(() => maps.suggest({ text: "412 7th", sessionToken: TOKEN }));

    expect(error.reason).toBe("not_allowed");
  });

  it.each([
    ["answers 429", answer(429)],
    ["answers 500", answer(500)],
    ["throws", new Error("socket hang up")],
    ["times out", Object.assign(new Error("timeout"), { name: "TimeoutError" })],
  ])(
    "Given Google %s, when a call runs, then it throws MapsUnavailable with reason unavailable",
    async (_name, outcome) => {
      const net = fetchAnswering(outcome);
      const maps = createMapsProvider(withKey, { fetch: net.fetch });

      const error = await failureOf(() => maps.suggest({ text: "412 7th", sessionToken: TOKEN }));

      expect(error.reason).toBe("unavailable");
    },
  );

  it("Given Google answers 200 without a location, when resolve runs, then it throws MapsUnavailable with reason unavailable", async () => {
    const net = fetchAnswering(answer(200, { formattedAddress: "412 7th Ave" }));
    const maps = createMapsProvider(withKey, { fetch: net.fetch });

    const error = await failureOf(() => maps.resolve({ placeId: "abc", sessionToken: TOKEN }));

    expect(error.reason).toBe("unavailable");
  });

  it("Given any failed call, when the error is read, then its message has no key, typed text or answer body", async () => {
    const net = fetchAnswering(answer(500, { error: { message: "secret vendor body 9 Elm St" } }));
    const maps = createMapsProvider(withKey, { fetch: net.fetch });

    const error = await failureOf(() => maps.suggest({ text: "9 Elm St", sessionToken: TOKEN }));

    expect(error.message).not.toContain(KEY);
    expect(error.message).not.toContain("9 Elm St");
    expect(error.message).not.toContain("secret vendor body");
  });
});

// Spec: agent-os/specs/2026-12-15-1140-offer-area (Places)
const component = (text: string, ...types: string[]) => ({
  longText: text,
  shortText: text,
  types,
});

describe("google maps adapter city and ZIP (fake fetch)", () => {
  it("Given a picked suggestion, when the Google adapter resolves it, then it asks for `formattedAddress,location,addressComponents` and answers the city (`locality`, else `sublocality_level_1`, else `postal_town`) and the ZIP (`postal_code`)", async () => {
    const details = (components: unknown[]) =>
      answer(200, {
        formattedAddress: "412 7th Ave, Brooklyn, NY 11215, USA",
        location: { latitude: 40.6635, longitude: -73.9826 },
        addressComponents: components,
      });
    const street = component("7th Avenue", "route");
    const zip = component("11215", "postal_code");
    const cases = [
      {
        components: [
          street,
          component("Park Slope", "neighborhood", "political"),
          component("Brooklyn", "sublocality_level_1", "sublocality", "political"),
          component("New York", "locality", "political"),
          zip,
        ],
        city: "New York",
      },
      {
        components: [
          street,
          component("Brooklyn", "sublocality_level_1", "sublocality", "political"),
          zip,
        ],
        city: "Brooklyn",
      },
      { components: [street, component("Kings Town", "postal_town"), zip], city: "Kings Town" },
    ];

    for (const { components, city } of cases) {
      const net = fetchAnswering(details(components));
      const maps = createMapsProvider(withKey, { fetch: net.fetch });

      const place = await maps.resolve({ placeId: "abc_1-x", sessionToken: TOKEN });

      const init = net.fn.mock.calls[0]?.[1];
      expect(new Headers(init?.headers).get("X-Goog-FieldMask")).toBe(
        "formattedAddress,location,addressComponents",
      );
      expect(place).toEqual({
        text: "412 7th Ave, Brooklyn, NY 11215, USA",
        lat: 40.6635,
        lng: -73.9826,
        city,
        postalCode: "11215",
      });
    }
  });

  it("Given place details with no city or ZIP component, when resolved, then city or postalCode is null", async () => {
    const withComponents = (components: unknown) =>
      fetchAnswering(
        answer(200, {
          formattedAddress: "Somewhere, USA",
          location: { latitude: 40.1, longitude: -74.2 },
          ...(components === undefined ? {} : { addressComponents: components }),
        }),
      );
    const noCity = withComponents([component("08701", "postal_code")]);
    const noZip = withComponents([component("Lakewood", "locality", "political")]);
    const none = withComponents(undefined);

    const [a, b, c] = await Promise.all(
      [noCity, noZip, none].map((net) =>
        createMapsProvider(withKey, { fetch: net.fetch }).resolve({
          placeId: "abc",
          sessionToken: TOKEN,
        }),
      ),
    );

    expect(a).toMatchObject({ city: null, postalCode: "08701" });
    expect(b).toMatchObject({ city: "Lakewood", postalCode: null });
    expect(c).toMatchObject({ city: null, postalCode: null });
  });
});

// Spec: agent-os/specs/2026-12-20-2025-google-review-link (B295): `kind: "business"` finds
// businesses (establishments), not street addresses; no kind stays the B82 address search.
describe("maps search for a business (B295)", () => {
  it('Given the Google adapter, when it searches for a business, then it calls Places Autocomplete (New) with includedPrimaryTypes ["establishment"], both countries and the session token', async () => {
    const net = fetchAnswering(answer(200, { suggestions: [] }));
    const maps = createMapsProvider(withKey, { fetch: net.fetch });

    await maps.suggest({ text: "Bright Home", sessionToken: TOKEN, kind: "business" });

    const [url, init] = net.fn.mock.calls[0] ?? [];
    expect(String(url)).toBe("https://places.googleapis.com/v1/places:autocomplete");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      input: "Bright Home",
      sessionToken: TOKEN,
      includedRegionCodes: ["us", "il"],
      includedPrimaryTypes: ["establishment"],
    });
  });

  it("Given the Google adapter, when it searches for an address (no kind), then the request is the same as before (no includedPrimaryTypes)", async () => {
    const plain = fetchAnswering(answer(200, { suggestions: [] }));
    const named = fetchAnswering(answer(200, { suggestions: [] }));

    await createMapsProvider(withKey, { fetch: plain.fetch }).suggest({
      text: "412 7th",
      sessionToken: TOKEN,
    });
    await createMapsProvider(withKey, { fetch: named.fetch }).suggest({
      text: "412 7th",
      sessionToken: TOKEN,
      kind: "address",
    });

    for (const net of [plain, named]) {
      expect(JSON.parse(String(net.fn.mock.calls[0]?.[1]?.body))).toEqual({
        input: "412 7th",
        sessionToken: TOKEN,
        includedRegionCodes: ["us", "il"],
      });
    }
  });

  it('Given the fake adapter, when it searches for the business "Bright Home", then it answers fixed businesses (name and address), not street addresses, and records the kind', async () => {
    const maps = createFakeMapsProvider();

    const businesses = await maps.suggest({
      text: "Bright Home",
      sessionToken: TOKEN,
      kind: "business",
    });
    const addresses = await maps.suggest({ text: "Bright Home", sessionToken: TOKEN });

    expect(businesses.length).toBeGreaterThan(0);
    expect(businesses.length).toBeLessThanOrEqual(5);
    for (const place of businesses) {
      expect(place.mainText).toContain("Bright Home");
      expect(place.placeId).toMatch(/^[A-Za-z0-9_-]{1,255}$/);
    }
    expect(addresses).toEqual([]);
    expect(maps.calls[0]).toMatchObject({ text: "Bright Home", kind: "business" });
  });
});

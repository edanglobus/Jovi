import { closeSettlement, getHealth } from "@jovi/shared";
import { afterEach, describe, expect, it, vi } from "vitest";

const API_URL = "https://api.example.com";
const UUID = "0193b0a0-0000-7000-8000-0000000000c3";
const BUSINESS_ID = "0193b0a0-0000-7000-8000-0000000000a1";
const TECH_ID = "0193b0a0-0000-7000-8000-0000000000a2";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** Stubs the browser fetch; returns the calls it got. */
function stubFetch(answer: Response = json(200, { status: "ok" })) {
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => answer.clone());
  vi.stubGlobal("fetch", fetch);
  const sent = () => {
    const [url, init] = fetch.mock.calls[0] ?? [];
    return { url, headers: new Headers(init?.headers) };
  };
  return { fetch, sent };
}

/** Fresh modules, config loaded from a fake /config.json with these values. */
async function loadWith(values: Record<string, string>) {
  vi.resetModules();
  const config = await import("./config");
  await config.loadConfig(async () => new Response(JSON.stringify(values)));
  return import("./api");
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("web API client", () => {
  it("Given config with an API url, when the web client calls a route, then the browser fetch gets that url plus the route path, with accept: application/json", async () => {
    const { getApi } = await loadWith({ EXPO_PUBLIC_API_URL: API_URL });
    const { fetch, sent } = stubFetch();

    const result = await getApi().call(getHealth, {});

    expect(result).toEqual({ ok: true, value: { status: "ok" } });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(sent().url).toBe(`${API_URL}/health`);
    expect(sent().headers.get("accept")).toBe("application/json");
  });

  it("Given config with no API url, when the web client calls a route, then it answers service_unavailable and nothing is fetched", async () => {
    const { getApi } = await loadWith({});
    const { fetch } = stubFetch();

    const result = await getApi().call(getHealth, {});

    expect(result).toMatchObject({ ok: false, error: { code: "service_unavailable" } });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("Given an idempotent route and no key, when the web client calls it, then idempotency-key is a new crypto.randomUUID()", async () => {
    const { getApi } = await loadWith({ EXPO_PUBLIC_API_URL: API_URL });
    const { sent } = stubFetch(json(500, { error: { code: "internal_error", message: "x" } }));
    const randomUUID = vi.spyOn(crypto, "randomUUID").mockReturnValue(UUID);

    await getApi().call(closeSettlement, { body: { businessId: BUSINESS_ID, techId: TECH_ID } });

    expect(randomUUID).toHaveBeenCalledTimes(1);
    expect(sent().headers.get("idempotency-key")).toBe(UUID);
  });

  it("Given no one signed in (before B97), when the web client calls a route, then no authorization header is sent", async () => {
    const { getApi } = await loadWith({ EXPO_PUBLIC_API_URL: API_URL });
    const { sent } = stubFetch();

    await getApi().call(getHealth, {});

    expect(sent().headers.has("authorization")).toBe(false);
  });

  it("Given getAccessToken and onUnauthorized, when the API answers 401, then onUnauthorized gets the token that was sent", async () => {
    const { createWebApi } = await loadWith({ EXPO_PUBLIC_API_URL: API_URL });
    const { sent } = stubFetch(json(401, { error: { code: "unauthorized", message: "No" } }));
    const onUnauthorized = vi.fn();
    const api = createWebApi({
      baseUrl: API_URL,
      getAccessToken: async () => "token-1",
      onUnauthorized,
    });

    const result = await api.call(getHealth, {});

    expect(result).toMatchObject({ ok: false, status: 401 });
    expect(sent().headers.get("authorization")).toBe("Bearer token-1");
    expect(onUnauthorized).toHaveBeenCalledWith("token-1");
  });

  it("Given config loaded, when getApi() is read twice, then it is the same client; before config loaded, it throws", async () => {
    vi.resetModules();
    const before = await import("./api");

    const readEarly = () => before.getApi();

    expect(readEarly).toThrow();
    const { getApi } = await loadWith({ EXPO_PUBLIC_API_URL: API_URL });
    expect(getApi()).toBe(getApi());
  });
});

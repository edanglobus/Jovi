// Spec: agent-os/specs/2026-12-22-1603-push-receipts (B360), "Read the receipts": the receipts
// reader the push integration makes from config. Fake fetch: no real call, no real key.
import { inspect } from "node:util";
import { describe, expect, it } from "vitest";
import { loadConfig } from "../../platform/config";
import { createPushReceipts, PushSendFailed } from "./index";

const ACCESS_TOKEN = "expo-access-token-0123456789";
const PHONE = "ExponentPushToken[phone-aaaaaaaa]";
const RECEIPTS_URL = "https://exp.host/--/api/v2/push/getReceipts";

const required = {
  TRUSTED_PROXY_COUNT: "1",
  LIMITS_HMAC_SECRET: "l".repeat(32),
  RESERVED_NAMES_HMAC_SECRET: "r".repeat(32),
};
const expoConfig = () =>
  loadConfig({ ...required, PUSH_PROVIDER: "expo", EXPO_ACCESS_TOKEN: ACCESS_TOKEN });

type Call = { url: string; init: RequestInit };

function setup(answer: () => Response | Promise<Response>, config = expoConfig()) {
  const calls: Call[] = [];
  const fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return answer();
  }) as typeof globalThis.fetch;
  return { reader: createPushReceipts(config, { fetch }), calls };
}

const failure = async (reading: Promise<unknown>) =>
  reading.then(
    () => undefined,
    (thrown: unknown) => thrown,
  );

describe("Expo push receipts reader", () => {
  it("Given due tickets, when the read item runs, then one call goes to Expo's getReceipts url with the access token as Bearer and the due ids", async () => {
    const { reader, calls } = setup(
      () =>
        new Response(
          JSON.stringify({
            data: {
              "ticket-ok": { status: "ok" },
              "ticket-gone": {
                status: "error",
                message: `"${PHONE}" is not a registered push notification recipient`,
                details: { error: "DeviceNotRegistered" },
              },
              "ticket-odd": { status: "error", message: "odd" },
            },
          }),
        ),
    );

    const receipts = await reader.read(["ticket-ok", "ticket-gone", "ticket-odd", "ticket-later"]);

    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(RECEIPTS_URL);
    expect(calls[0]?.init.method).toBe("POST");
    const headers = new Headers(calls[0]?.init.headers);
    expect(headers.get("authorization")).toBe(`Bearer ${ACCESS_TOKEN}`);
    expect(headers.get("content-type")).toBe("application/json");
    expect(calls[0]?.init.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      ids: ["ticket-ok", "ticket-gone", "ticket-odd", "ticket-later"],
    });
    expect([...receipts.entries()]).toEqual([
      ["ticket-ok", { ok: true }],
      ["ticket-gone", { ok: false, error: "DeviceNotRegistered" }],
      ["ticket-odd", { ok: false, error: "unknown" }],
    ]);
    expect(inspect([...receipts.entries()])).not.toContain(PHONE);
  });

  it("Given no due ticket, when the item runs, then no request goes to Expo", async () => {
    const { reader, calls } = setup(() => new Response(JSON.stringify({ data: {} })));

    const receipts = await reader.read([]);

    expect(calls).toEqual([]);
    expect(receipts.size).toBe(0);
  });

  const down = (name: string) => () => Promise.reject(new DOMException("down", name));
  // Expo may echo what was sent: none of it may reach the error.
  const status = (code: number) => () => new Response(`ticket-ok ${PHONE}`, { status: code });

  it.each([
    ["401", status(401), "not_allowed"],
    ["403", status(403), "not_allowed"],
    ["400", status(400), "unavailable"],
    ["413", status(413), "unavailable"],
    ["422", status(422), "unavailable"],
    ["429", status(429), "unavailable"],
    ["500", status(500), "unavailable"],
    ["503", status(503), "unavailable"],
    [
      "an errors list",
      () =>
        new Response(
          JSON.stringify({ errors: [{ code: "PUSH_TOO_MANY_RECEIPTS", message: `${PHONE}` }] }),
        ),
      "unavailable",
    ],
    ["a bad answer", () => new Response("not json"), "unavailable"],
    ["an answer with no data", () => new Response(JSON.stringify({ data: [] })), "unavailable"],
    ["a network failure", down("NetworkError"), "unavailable"],
    ["a timeout", down("TimeoutError"), "unavailable"],
  ] as const)(
    "Given getReceipts answers 401 or 403, any other status (400, 413, 422, 429, 5xx), an `errors` list or a bad answer, or the network fails or times out, when the item runs, then it throws (`not_allowed` or `unavailable`) so the queue retries, and every ticket stays: %s",
    async (_, answer, reason) => {
      const { reader } = setup(answer);

      const error = await failure(reader.read(["ticket-ok"]));

      expect(error).toBeInstanceOf(PushSendFailed);
      expect(error).toMatchObject({ reason });
      const written = inspect(error, { depth: 5 });
      for (const secret of [PHONE, ACCESS_TOKEN, "ticket-ok"]) {
        expect(written).not.toContain(secret);
      }
    },
  );

  it("Given `PUSH_PROVIDER=fake`, when the receipts reader is made, then it is the fake and calls nothing", async () => {
    const { reader, calls } = setup(
      () => new Response(JSON.stringify({ data: { "ticket-ok": { status: "ok" } } })),
      loadConfig(required),
    );

    const receipts = await reader.read(["ticket-ok"]);

    expect(calls).toEqual([]);
    expect(receipts).toBeInstanceOf(Map);
    expect(receipts.size).toBe(0);
  });
});

// Spec: agent-os/specs/2026-12-14-0900-notifications
import { describe, expect, it } from "vitest";
import { loadConfig } from "../../platform/config";
import { createLogger } from "../../platform/logger";
import { createFakePushSender } from "./fake";
import { createPushSender, type PushMessage } from "./index";

// Required since B42.
const required = {
  TRUSTED_PROXY_COUNT: "1",
  LIMITS_HMAC_SECRET: "l".repeat(32),
  RESERVED_NAMES_HMAC_SECRET: "r".repeat(32),
};

const message = {
  userId: "0193b6a0-7c00-7000-8000-0000000000a1",
  businessId: "0193b6a0-7c00-7000-8000-00000000000a",
  notificationId: "0193b6a0-7c00-7000-8000-0000000000d1",
  category: "job_offer",
  jobId: "0193b6a0-7c00-7000-8000-0000000000c1",
  text: null,
} as const;

describe("push sender", () => {
  it("given dev config, when a push is sent, then the fake keeps it", async () => {
    const push = createFakePushSender();
    await push.send(message);
    expect(push.sent).toEqual([message]);
    await expect(createPushSender(loadConfig(required)).send(message)).resolves.toBeUndefined();
  });

  // Spec: agent-os/specs/2026-12-18-2232-offer-push-area (B208)
  it("given the fake push sender, when a message with text is sent, then `sent` keeps the text", async () => {
    const push = createFakePushSender();
    const withText = {
      ...message,
      text: { title: "New job offer", body: "Lockout · Brooklyn · Urgent" },
    } satisfies PushMessage;

    await push.send(withText);

    expect(push.sent).toEqual([withText]);
    expect(push.sent[0]?.text).toEqual({
      title: "New job offer",
      body: "Lockout · Brooklyn · Urgent",
    });
  });

  // Spec: agent-os/specs/2026-12-22-1500-real-push (B73)
  it("Given PUSH_PROVIDER=expo and an EXPO_ACCESS_TOKEN, when the push sender is made, then it is the Expo adapter (no more not built refusal)", async () => {
    const config = loadConfig({
      ...required,
      PUSH_PROVIDER: "expo",
      EXPO_ACCESS_TOKEN: "expo-access-token-0123456789",
    });
    const urls: string[] = [];
    const fetch = (async (url: string | URL | Request) => {
      urls.push(String(url));
      return new Response(JSON.stringify({ data: [{ status: "ok", id: "t-1" }] }));
    }) as typeof globalThis.fetch;
    const devices = {
      tokensOf: async () => ["ExponentPushToken[aaaaaaaaaaaa]"],
      forget: async () => undefined,
      keepTickets: async () => undefined,
    };

    await createPushSender(config, { devices, logger: createLogger("fatal"), fetch }).send(message);

    expect(urls).toEqual(["https://exp.host/--/api/v2/push/send"]);
  });
});

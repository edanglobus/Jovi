import { describe, expect, it } from "vitest";
import { loadConfig } from "../../platform/config";
import { createSmsProvider } from "./index";

// Required since B42.
const required = {
  TRUSTED_PROXY_COUNT: "1",
  LIMITS_HMAC_SECRET: "l".repeat(32),
  RESERVED_NAMES_HMAC_SECRET: "r".repeat(32),
};

describe("SMS provider", () => {
  it("uses the fake in dev and returns a message id", async () => {
    const sms = createSmsProvider(loadConfig(required));

    const result = await sms.send({ to: "+15550001111", body: "Your tech is on the way" });

    expect(result.providerMessageId).toBe("fake-1");
  });

  it("refuses Twilio until its adapter is built", () => {
    expect(() => createSmsProvider(loadConfig({ ...required, SMS_PROVIDER: "twilio" }))).toThrow();
  });
});

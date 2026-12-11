import { describe, expect, it } from "vitest";
import { loadConfig } from "../../platform/config";
import { createSmsProvider } from "./index";

describe("SMS provider", () => {
  it("uses the fake in dev and returns a message id", async () => {
    const sms = createSmsProvider(loadConfig({}));

    const result = await sms.send({ to: "+15550001111", body: "Your tech is on the way" });

    expect(result.providerMessageId).toBe("fake-1");
  });

  it("refuses Twilio until its adapter is built", () => {
    expect(() => createSmsProvider(loadConfig({ SMS_PROVIDER: "twilio" }))).toThrow();
  });
});

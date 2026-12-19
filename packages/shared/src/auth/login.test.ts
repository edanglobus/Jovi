// Moved from apps/mobile/src/features/auth (B97, ADR 0016). Spec: 2026-12-13-0840-login

import { describe, expect, it } from "vitest";
import { type PhoneE164, parseAppConfig } from "../index";
import { createFakeAuthClient } from "./auth-client.fake";
import {
  codeDigits,
  formatUsPhone,
  requestCode,
  resendText,
  secondsUntilResend,
  submitCode,
  typeCode,
  welcomeWays,
} from "./login";

const PHONE = "+15552140198" as PhoneE164;

describe("Welcome", () => {
  // Updated by B132 (spec 2026-12-15-0510-login-without-sms, ADR 0020): the phone code way in is
  // gone in V0, so the flag now hides "Log in" and "Create account" is always there.
  it('Given the app config flag `passwordLogin` is off (the default until B44), when Welcome shows, then only "Create account" is shown (the flag only hides the button; the API decides)', () => {
    expect(welcomeWays(parseAppConfig({}))).toEqual(["create_account"]);
    expect(welcomeWays(parseAppConfig({ EXPO_PUBLIC_EMAIL_LOGIN: "on" }))).toEqual([
      "log_in",
      "create_account",
    ]);
  });

  // B132 (spec 2026-12-15-0510-login-without-sms, Phone rules): replaces the line above, whose
  // phone button is gone in V0. SMS code login comes back in V1.
  it("Given V0 config, when Welcome shows, then no phone code button is shown", () => {
    const ways = welcomeWays(parseAppConfig({}));

    expect(ways).not.toContain("phone");
    expect(ways.length).toBeGreaterThan(0);
  });
});

describe("Phone number", () => {
  it("Given a valid US number, when the person asks for a code, then a 6-digit code is sent and the code screen opens", async () => {
    const auth = createFakeAuthClient();
    const now = new Date("2026-12-14T10:00:00Z");
    const result = await requestCode(auth, "(555) 214-0198", now);
    expect(result).toEqual({ kind: "sent", phone: PHONE, sentAt: now });
    expect(auth.sentTo).toEqual([PHONE]);
  });

  it("Given a number that is not a valid US number, when the person asks for a code, then Phone number shows an inline error and no code is sent", async () => {
    const auth = createFakeAuthClient();
    for (const typed of ["", "555", "(155) 214-0198", "+44 20 7946 0958", "abc"]) {
      expect(await requestCode(auth, typed, new Date())).toEqual({ kind: "invalid" });
    }
    expect(auth.sentTo).toEqual([]);
  });

  it("Given sending a code fails, when the person asks for one, then Phone number shows a retry message and stays open", async () => {
    const auth = createFakeAuthClient({ sendFails: true });
    expect(await requestCode(auth, "5552140198", new Date())).toEqual({ kind: "failed" });
  });
});

describe("SMS code", () => {
  it("Given a code screen, when the 6th digit is typed, then the app logs in without a button tap", async () => {
    expect(codeDigits("48291")).toEqual({ digits: "48291", complete: false });
    expect(codeDigits("482 917")).toEqual({ digits: "482917", complete: true });
    expect(codeDigits("4829170")).toEqual({ digits: "482917", complete: true });

    const auth = createFakeAuthClient({ code: "482917" });
    await requestCode(auth, "5552140198", new Date());
    expect(await typeCode(auth, PHONE, "48291")).toEqual({ digits: "48291", result: null });
    expect(await auth.getSession()).toBeNull();
    expect(await typeCode(auth, PHONE, "482917")).toEqual({
      digits: "482917",
      result: { kind: "signed_in" },
    });
    expect(await auth.getSession()).not.toBeNull();
  });

  it("Given a wrong code, when it is sent, then the boxes show an error", async () => {
    const auth = createFakeAuthClient({ code: "482917" });
    expect(await submitCode(auth, PHONE, "000000")).toEqual({ kind: "wrong" });
    expect(await auth.getSession()).toBeNull();
  });

  it("Given verifying fails for another reason, when a code is sent, then the screen shows a retry message", async () => {
    const auth = createFakeAuthClient({ verifyFails: true });
    expect(await submitCode(auth, PHONE, "482917")).toEqual({ kind: "failed" });
  });

  it("Given a code sent less than 30 s ago, when the person looks at resend, then it shows the time left", () => {
    const sentAt = new Date("2026-12-14T10:00:00Z");
    const at = (seconds: number) => new Date(sentAt.getTime() + seconds * 1000);
    expect(secondsUntilResend(sentAt, at(6))).toBe(24);
    expect(resendText(secondsUntilResend(sentAt, at(6)))).toEqual({ wait: "0:24" });
    expect(secondsUntilResend(sentAt, at(29.5))).toBe(1);
    expect(secondsUntilResend(sentAt, at(30))).toBe(0);
    expect(resendText(0)).toEqual({ wait: null });
  });
});

describe("formatUsPhone", () => {
  it("Given a US E.164 number, when it is shown, then it reads +1 (555) 214-0198", () => {
    expect(formatUsPhone(PHONE)).toBe("+1 (555) 214-0198");
  });
});

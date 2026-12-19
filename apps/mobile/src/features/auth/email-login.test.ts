// B132 (spec 2026-12-15-0510-login-without-sms): the phone's sign up and reset words and the
// in-memory draft between Create account / Forgot password and the code screens.
import { describe, expect, it } from "vitest";
import { t } from "../../i18n";
import { createEmailLoginDraft } from "./email-login-draft";
import { askErrorKey, fieldErrorKeys, finishErrorKey } from "./email-login-text";

const details = {
  name: "Dani Levi",
  email: "dani@example.com",
  phone: null,
  password: "blue-van-keys-42",
};
const AT = new Date("2026-12-19T15:00:00Z");

describe("Create account and Email code words (B132)", () => {
  it("Given marked fields, when Create account shows them, then each field has its own line", () => {
    const keys = fieldErrorKeys({
      name: "required",
      email: "invalid",
      phone: "invalid",
      password: "too_short",
    });

    expect(Object.fromEntries(Object.entries(keys).map(([field, key]) => [field, t(key)]))).toEqual(
      {
        name: "Enter your name.",
        email: "Enter a valid email.",
        phone: "Enter a valid US phone number.",
        password: "Use at least 10 characters.",
      },
    );
  });

  it("Given each failed step, when the screen shows it, then the line never says whether the email has an account", () => {
    const lines = [
      askErrorKey({ kind: "wait" }),
      askErrorKey({ kind: "limited" }),
      askErrorKey({ kind: "failed" }),
      finishErrorKey({ kind: "wrong_code" }),
      finishErrorKey({ kind: "password", problem: "leaked" }),
      finishErrorKey({ kind: "failed" }),
    ].map((key) => (key ? t(key) : ""));

    expect(askErrorKey({ kind: "sent", sentAt: AT })).toBeNull();
    expect(finishErrorKey({ kind: "signed_in" })).toBeNull();
    for (const line of lines) {
      expect(line).not.toBe("");
      expect(line).not.toMatch(/account|registered|unknown|no such/i);
    }
  });
});

describe("Sign up and reset draft (B132)", () => {
  it("Given a sign up draft, when the reset screen reads it, then it gets nothing; when cleared, then the password is gone", () => {
    const draft = createEmailLoginDraft();
    draft.set({ kind: "sign_up", details, sentAt: AT });

    expect(draft.read("sign_up")?.details.password).toBe("blue-van-keys-42");
    expect(draft.read("reset")).toBeNull();
    draft.clear();
    expect(draft.read("sign_up")).toBeNull();
  });

  it("Given a reset draft, when a code is sent again, then the timer starts from the new time", () => {
    const draft = createEmailLoginDraft();
    draft.set({ kind: "reset", name: "dani@example.com", sentAt: AT });
    const later = new Date(AT.getTime() + 31_000);

    draft.resent(later);

    expect(draft.read("reset")).toEqual({ kind: "reset", name: "dani@example.com", sentAt: later });
  });
});

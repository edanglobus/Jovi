// Spec: agent-os/specs/2026-12-23-1434-phone-team-invites (B480), "Shared rules": what both apps' invite
// forms and waiting lists decide the same way. No words here: each app has its own.
import { describe, expect, it } from "vitest";
import {
  checkInviteContact,
  formatDate,
  inviteAppUrl,
  inviteDaysLeft,
  inviteWays,
  isInviteExpired,
  resendEnd,
  smsUrl,
  whatsAppUrl,
} from "./index";

const PHONE = "+15125550163";
const MESSAGE = "Join our team: https://app.example.com/join#t=a_b-1";
const MADE = Date.parse("2026-12-22T20:10:00.000Z");
const SECOND = 1000;
const HOUR = 3600 * SECOND;
const DAY = 24 * HOUR;
const at = (ms: number) => new Date(MADE + ms);
const invite = { expired: false, expiresAt: at(7 * DAY).toISOString() };

describe("the contact of an invite", () => {
  it("Given a typed phone and email, when one way is picked, then only the contact of that way is given, as the API takes it", () => {
    const typed = { phone: "(512) 555-0163", email: " Luis@Example.com " };

    const checked = (["text", "whatsapp", "email"] as const).map((channel) =>
      checkInviteContact({ channel, ...typed }),
    );

    expect(checked).toEqual([
      { ok: true, value: { channel: "text", phone: PHONE } },
      { ok: true, value: { channel: "whatsapp", phone: PHONE } },
      { ok: true, value: { channel: "email", email: "luis@example.com" } },
    ]);
  });

  it("Given a bad or empty phone or email, then it says which one, and the other way's field does not count", () => {
    const phones = ["12", ""].map((phone) =>
      checkInviteContact({ channel: "text", phone, email: "luis@example.com" }),
    );
    const emails = ["luis@", ""].map((email) =>
      checkInviteContact({ channel: "email", phone: PHONE, email }),
    );

    expect(phones).toEqual([
      { ok: false, error: "phone_invalid" },
      { ok: false, error: "phone_invalid" },
    ]);
    expect(emails).toEqual([
      { ok: false, error: "email_invalid" },
      { ok: false, error: "email_invalid" },
    ]);
  });
});

describe("the ways to send an invite", () => {
  it("Given a way, then its address opens Messages or WhatsApp with the message; email, or no phone, opens nothing", () => {
    const urls = [
      inviteAppUrl("text", PHONE, MESSAGE),
      inviteAppUrl("whatsapp", PHONE, MESSAGE),
      inviteAppUrl("email", PHONE, MESSAGE),
      inviteAppUrl("text", null, MESSAGE),
    ];

    expect(urls).toEqual([smsUrl(PHONE, MESSAGE), whatsAppUrl(PHONE, MESSAGE), null, null]);
  });

  it("Given the way that was used, then it comes first and the other two follow", () => {
    expect(inviteWays("text")).toEqual(["text", "whatsapp", "email"]);
    expect(inviteWays("whatsapp")).toEqual(["whatsapp", "text", "email"]);
    expect(inviteWays("email")).toEqual(["email", "text", "whatsapp"]);
  });
});

describe("how long an invite works", () => {
  it("Given an invite made this minute, then 7 days are left, never 8, also by a clock that is a minute behind", () => {
    const left = [-59 * SECOND, 0, 59 * SECOND].map((ms) => inviteDaysLeft(invite, at(ms)));

    expect(left).toEqual([7, 7, 7]);
  });

  it("Given less than a day left, then 1 day is left, never 0", () => {
    const left = [6 * DAY + HOUR, 7 * DAY - SECOND].map((ms) => inviteDaysLeft(invite, at(ms)));

    expect(left).toEqual([1, 1]);
  });

  it("Given the API says expired, or the clock passed the end, then it is expired", () => {
    const byApi = isInviteExpired({ ...invite, expired: true }, at(0));
    const byClock = [7 * DAY - SECOND, 7 * DAY].map((ms) => isInviteExpired(invite, at(ms)));

    expect(byApi).toBe(true);
    expect(byClock).toEqual([false, true]);
  });

  it('Given the end of an invite and the business time zone, when shown as `monthDay`, then it reads "Dec 29"', () => {
    const day = formatDate("2026-12-30T03:00:00.000Z", {
      locale: "en-US",
      timeZone: "America/Chicago",
      show: "monthDay",
    });

    expect(day).toBe("Dec 29");
  });
});

describe("a resend that failed", () => {
  it.each([
    ["already_member", null],
    ["rate_limited", null],
    ["validation_failed", null],
    ["forbidden", "refused"],
    ["permission_denied", "refused"],
    ["no_business", "refused"],
    ["invite_used", "used"],
    ["not_found", "gone"],
    ["service_unavailable", "unsure"],
    ["internal_error", "unsure"],
  ])(
    "Given %s, then the old link ends as %s (null: nothing changed, it still works)",
    (code, end) => {
      expect(resendEnd(code)).toBe(end);
    },
  );
});

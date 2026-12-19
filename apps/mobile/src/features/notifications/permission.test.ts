// Spec: agent-os/specs/2026-12-14-2140-notification-center (Phone permission)
import { describe, expect, it, vi } from "vitest";
import {
  bannerFor,
  explainerAnswer,
  type PhonePermission,
  unavailablePermission,
} from "./permission";

function fakePermission(): PhonePermission & { asked: number } {
  const fake = {
    asked: 0,
    status: async () => "undetermined" as const,
    ask: async () => {
      fake.asked += 1;
      return "granted" as const;
    },
  };
  return fake;
}

describe("bannerFor", () => {
  it('Given the phone said no to notifications, when the inbox or settings show, then the "Notifications are off" banner shows with a link that opens the phone\'s settings', () => {
    expect(bannerFor("denied")).toEqual({
      kind: "off",
      title: "Notifications are off",
      action: "openPhoneSettings",
    });
  });

  it('Given the phone was never asked, when the inbox or settings show, then the "Turn on notifications" banner shows and opens the explainer', () => {
    expect(bannerFor("undetermined")).toEqual({
      kind: "turn_on",
      title: "Turn on notifications",
      action: "openExplainer",
    });
  });

  it("Given notifications are allowed, or the phone can't tell yet, when the inbox or settings show, then no banner shows", () => {
    expect(bannerFor("granted")).toBeNull();
    expect(bannerFor("unavailable")).toBeNull();
  });
});

describe("explainerAnswer", () => {
  it('Given the explainer, when the person taps "Turn on notifications", then the phone is asked (only from here) and the explainer closes', async () => {
    const phone = fakePermission();

    const closed = await explainerAnswer("turn_on", phone);

    expect(phone.asked).toBe(1);
    expect(closed).toBe(true);
  });

  it('Given the explainer, when the person taps "Not now", then the phone is not asked and the explainer closes', async () => {
    const phone = fakePermission();
    const ask = vi.spyOn(phone, "ask");

    const closed = await explainerAnswer("not_now", phone);

    expect(ask).not.toHaveBeenCalled();
    expect(closed).toBe(true);
  });
});

describe("unavailablePermission", () => {
  it('Given this build (no push library yet), when the permission is read, then it is "can\'t tell" and nothing asks the phone', async () => {
    const status = await unavailablePermission.status();
    const answer = await unavailablePermission.ask();

    expect(status).toBe("unavailable");
    expect(answer).toBe("unavailable");
  });
});

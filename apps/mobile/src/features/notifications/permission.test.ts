// Spec: agent-os/specs/2026-12-14-2140-notification-center (Phone permission)
import { describe, expect, it, vi } from "vitest";
import {
  bannerFor,
  explainerAnswer,
  type PhonePermission,
  readPermission,
  statusOf,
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

describe("statusOf", () => {
  // Spec: agent-os/specs/2026-12-26-2030-ask-for-notifications
  it('Given an Android phone that says "denied" but can still be asked, then it counts as never asked; given one that can\'t, or an iPhone, then as no', () => {
    const no = { status: "denied", canAskAgain: true } as const;

    expect(statusOf(no, "android")).toBe("undetermined");
    expect(statusOf({ ...no, canAskAgain: false }, "android")).toBe("denied");
    expect(statusOf(no, "ios")).toBe("denied");
    expect(statusOf({ status: "granted", canAskAgain: true }, "android")).toBe("granted");
  });
});

describe("readPermission", () => {
  // Spec: agent-os/specs/2026-12-22-0900-phone-push-signup
  it("Given the phone fails to read the permission, when a screen shows, then it is \"can't tell\" and only the error's name is logged", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const phone = fakePermission();
    phone.status = () => Promise.reject(new TypeError("secret detail"));

    expect(await readPermission(phone)).toBe("unavailable");

    expect(warn.mock.calls).toEqual([["notification permission read failed", "TypeError"]]);
    warn.mockRestore();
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

  // Spec: agent-os/specs/2026-12-22-0900-phone-push-signup
  it("Given the phone's ask fails, when the person taps \"Turn on notifications\", then the explainer still closes, nothing is saved and only the error's name is logged", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const phone = fakePermission();
    phone.ask = () => Promise.reject(new TypeError("secret detail"));
    const onGranted = vi.fn(async () => undefined);

    const closed = await explainerAnswer("turn_on", phone, onGranted);

    expect(closed).toBe(true);
    expect(onGranted).not.toHaveBeenCalled();
    expect(warn.mock.calls).toEqual([["notification permission ask failed", "TypeError"]]);
    warn.mockRestore();
  });

  it('Given the phone says yes and the save is slow, when the person taps "Turn on notifications", then the explainer closes without waiting for the save', async () => {
    const onGranted = vi.fn(() => new Promise<void>(() => undefined));

    const closed = await explainerAnswer("turn_on", fakePermission(), onGranted);

    expect(onGranted).toHaveBeenCalledTimes(1);
    expect(closed).toBe(true);
  }, 1000);
});

describe("unavailablePermission", () => {
  it('Given this build (no push library yet), when the permission is read, then it is "can\'t tell" and nothing asks the phone', async () => {
    const status = await unavailablePermission.status();
    const answer = await unavailablePermission.ask();

    expect(status).toBe("unavailable");
    expect(answer).toBe("unavailable");
  });
});

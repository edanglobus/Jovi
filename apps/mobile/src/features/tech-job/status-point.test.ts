// Spec: agent-os/specs/2026-12-14-2355-status-gps (F3 location if allowed, Permissions)
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  answerDenied,
  answerExplainer,
  moveBody,
  type PermissionStatus,
  type PhoneLocation,
  pickPhoneLocation,
  planMove,
  type RawPoint,
  RECENT_PLACE,
  sinceConsent,
  toStatusPoint,
} from "./status-point";
import { afterMove } from "./work";

const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const POINT: RawPoint = { lat: 40.7, lng: -74, accuracyMeters: 12 };

interface Fake extends PhoneLocation {
  asked: number;
  readings: number;
  recentReads: number;
}

function fake(
  status: PermissionStatus,
  opts: {
    askResult?: PermissionStatus;
    reading?: () => Promise<RawPoint | null>;
    recent?: () => Promise<RawPoint | null>;
  } = {},
): Fake {
  const phone: Fake = {
    asked: 0,
    readings: 0,
    recentReads: 0,
    status: async () => status,
    ask: async () => {
      phone.asked += 1;
      return opts.askResult ?? "granted";
    },
    current: async () => {
      phone.readings += 1;
      return opts.reading ? opts.reading() : POINT;
    },
    recent: async () => {
      phone.recentReads += 1;
      return opts.recent ? opts.recent() : null;
    },
  };
  return phone;
}

afterEach(() => vi.useRealTimers());

describe("planMove: when the person taps On the way or Arrived", () => {
  it("Given location was never asked, when the person taps On the way, then the explainer shows first and the phone's own dialog is not asked yet", async () => {
    const phone = fake("undetermined");

    const plan = await planMove("on_the_way", phone);

    expect(plan).toEqual({ kind: "explainer" });
    expect(phone.asked).toBe(0);
  });

  it("Given location is allowed, when the person taps On the way or Arrived, then no explainer shows and the move is sent with the point of that moment", async () => {
    for (const to of ["on_the_way", "arrived"] as const) {
      const phone = fake("granted");

      const plan = await planMove(to, phone);

      expect(plan).toEqual({ kind: "send", location: POINT });
      expect(phone.asked).toBe(0);
    }
  });

  it('Given location is refused, when the person taps On the way, then the "Location is off" view shows', async () => {
    const plan = await planMove("on_the_way", fake("denied"));

    expect(plan).toEqual({ kind: "denied" });
  });

  it("Given location is refused or never asked, when the person taps Arrived, then no view shows and the move is sent with no point", async () => {
    for (const status of ["denied", "undetermined"] as const) {
      const phone = fake(status);

      const plan = await planMove("arrived", phone);

      expect(plan).toEqual({ kind: "send" });
      expect(phone.readings).toBe(0);
    }
  });

  it("Given a phone with no location support, when the person moves a job, then no view shows and the move is sent with no point", async () => {
    for (const to of ["on_the_way", "arrived"] as const) {
      expect(await planMove(to, fake("unavailable"))).toEqual({ kind: "send" });
    }
  });

  it("Given an owner doing a job on their phone, when they move it, then the point follows the phone's permission, not their role", async () => {
    // The plan takes only the move and the phone: there is no role to look at.
    expect(planMove.length).toBe(2);
    expect(await planMove("arrived", fake("granted"))).toEqual({ kind: "send", location: POINT });
    expect(await planMove("arrived", fake("denied"))).toEqual({ kind: "send" });
  });
});

describe("answerExplainer", () => {
  it("Given the explainer, when the person taps Continue and the phone allows, then the move is sent with the phone's point (lat, lng, accuracy in meters)", async () => {
    const phone = fake("undetermined", { askResult: "granted" });

    const plan = await answerExplainer("continue", phone);

    expect(phone.asked).toBe(1);
    expect(plan).toEqual({ kind: "send", location: { lat: 40.7, lng: -74, accuracyMeters: 12 } });
  });

  it('Given the explainer, when the person taps Continue and the phone refuses, then the "Location is off" view shows', async () => {
    const phone = fake("undetermined", { askResult: "denied" });

    const plan = await answerExplainer("continue", phone);

    expect(phone.asked).toBe(1);
    expect(plan).toEqual({ kind: "denied" });
  });

  it("Given the explainer, when the person taps Not now, then the move is sent with no point and the phone's dialog is never asked", async () => {
    const phone = fake("undetermined");

    const plan = await answerExplainer("not_now", phone);

    expect(plan).toEqual({ kind: "send" });
    expect(phone.asked).toBe(0);
    expect(phone.readings).toBe(0);
  });
});

describe("answerDenied", () => {
  it("Given the Location is off view, when the person taps Continue without, then the move is sent with no point", () => {
    const openSettings = vi.fn();

    expect(answerDenied("continue_without", openSettings)).toEqual({ kind: "send" });
    expect(openSettings).not.toHaveBeenCalled();
  });

  it("Given the Location is off view, when the person taps Open Settings, then the phone's settings open and nothing is sent", () => {
    const openSettings = vi.fn();

    const plan = answerDenied("open_settings", openSettings);

    expect(openSettings).toHaveBeenCalledTimes(1);
    expect(plan).toEqual({ kind: "stay" });
  });
});

describe("the reading", () => {
  it("Given location is allowed, when the phone gives no point in time (5 s), then the move is sent with no point and nothing shows an error", async () => {
    vi.useFakeTimers();
    const phone = fake("granted", {
      reading: () =>
        new Promise(() => {
          // Never answers: the phone has no point in time.
        }),
    });

    const pending = planMove("on_the_way", phone);
    await vi.advanceTimersByTimeAsync(5000);

    await expect(pending).resolves.toEqual({ kind: "send" });
  });

  it("Given location is allowed, when the phone fails, then the move is sent with no point and nothing shows an error", async () => {
    const phone = fake("granted", { reading: () => Promise.reject(new Error("no fix")) });

    await expect(planMove("on_the_way", phone)).resolves.toEqual({ kind: "send" });
  });
});

describe("toStatusPoint", () => {
  it("Given a point inside the contract's ranges, when the move is built, then it is kept as is", () => {
    expect(toStatusPoint(POINT)).toEqual(POINT);
  });

  it.each([
    { lat: 91, lng: 0, accuracyMeters: 5 },
    { lat: -91, lng: 0, accuracyMeters: 5 },
    { lat: 0, lng: 181, accuracyMeters: 5 },
    { lat: 0, lng: -181, accuracyMeters: 5 },
    { lat: Number.NaN, lng: 0, accuracyMeters: 5 },
  ])(
    "Given a point outside the contract's ranges (%o), when the move is built, then it is sent with no point",
    (raw) => {
      expect(toStatusPoint(raw)).toBeUndefined();
    },
  );

  it("Given only the accuracy is bad, when the move is built, then the point is sent with no accuracy", () => {
    expect(toStatusPoint({ lat: 1, lng: 2, accuracyMeters: -1 })).toEqual({ lat: 1, lng: 2 });
    expect(toStatusPoint({ lat: 1, lng: 2, accuracyMeters: 100_001 })).toEqual({ lat: 1, lng: 2 });
  });
});

describe("moveBody", () => {
  it("Given a move sent with a point, when the body is built, then the point goes only in that job's move body for its own business", () => {
    expect(moveBody("b1", "on_the_way", ANN, POINT)).toEqual({
      businessId: "b1",
      status: "on_the_way",
      techId: ANN,
      location: POINT,
    });
  });

  it("Given a move with no point, when the body is built, then it has no location key", () => {
    const body = moveBody("b1", "arrived", ANN, undefined);

    expect(body).toEqual({ businessId: "b1", status: "arrived", techId: ANN });
    expect("location" in body).toBe(false);
  });

  // Spec: agent-os/specs/2026-12-24-0640-saved-moves-own-id (B577)
  it("Given Olive's own job, when she taps the next step, then the body has her id as `techId`, with and without a point", () => {
    const withPoint = moveBody("b1", "on_the_way", OLIVE, POINT);
    const without = moveBody("b1", "on_the_way", OLIVE);

    expect([withPoint.techId, without.techId]).toEqual([OLIVE, OLIVE]);
  });

  it("Given nobody signed in, when the body is built, then it has no `techId` key", () => {
    expect("techId" in moveBody("b1", "arrived", null)).toBe(false);
  });
});

describe("answers after a move with a point", () => {
  it("Given a move sent with a point, when the API answers offline, illegal change or another error, then the screen does what it does today and keeps no point", async () => {
    const plan = await planMove("on_the_way", fake("granted"));
    expect(plan).toEqual({ kind: "send", location: POINT });

    expect(
      afterMove({ ok: false, error: { code: "service_unavailable", message: "x" } }).outcome,
    ).toEqual({ kind: "offline" });
    expect(
      afterMove({ ok: false, error: { code: "illegal_status_change", message: "x" } }),
    ).toMatchObject({
      outcome: { kind: "reload" },
      reread: true,
      job: null,
    });
    expect(afterMove({ ok: false, error: { code: "boom", message: "x" } }).outcome).toEqual({
      kind: "failed",
      error: { code: "boom", message: "x" },
    });
  });
});

describe("pickPhoneLocation: an app built before the location module", () => {
  it("Given a phone with no location module, when the app starts, then the module is never loaded and moves go with no point", async () => {
    const load = vi.fn(() => fake("granted"));
    const phone = pickPhoneLocation(false, load);
    expect(load).not.toHaveBeenCalled();
    expect(await planMove("on_the_way", phone)).toEqual({ kind: "send" });
  });

  it("Given the module fails to load, when the app starts, then moves go with no point", async () => {
    const phone = pickPhoneLocation(true, () => {
      throw new Error("Cannot find native module 'ExpoLocation'");
    });
    expect(await planMove("on_the_way", phone)).toEqual({ kind: "send" });
  });

  it("Given a phone with the location module, when the app starts, then the real adapter is used", () => {
    const real = fake("granted");
    expect(pickPhoneLocation(true, () => real)).toBe(real);
  });
});

// Spec: agent-os/specs/2026-12-26-2200-faster-on-my-way
describe("a place the phone already has", () => {
  const RECENT: RawPoint = { lat: 40.71, lng: -74.01, accuracyMeters: 20 };
  const recent = async () => RECENT;

  it("Given the phone has a place from the last 15 seconds, when the person taps On the way, then it is sent and no new reading is waited for", async () => {
    const phone = fake("granted", { recent });

    expect(await planMove("on_the_way", phone)).toEqual({ kind: "send", location: RECENT });
    expect(phone.readings).toBe(0);
  });

  it("Given the phone has a place from the last 15 seconds, when the person taps Arrived, then a new reading is sent and the old one is never asked for", async () => {
    const phone = fake("granted", { recent });

    expect(await planMove("arrived", phone)).toEqual({ kind: "send", location: POINT });
    expect(phone.recentReads).toBe(0);
  });

  it("Given the person allowed location just now, when the move is sent, then its place is a new reading, never one from before they said yes", async () => {
    const phone = fake("undetermined", { recent, askResult: "granted" });

    expect(await answerExplainer("continue", phone)).toEqual({ kind: "send", location: POINT });
    expect(phone.recentReads).toBe(0);
  });

  it("Given the phone has no such place, or fails to give it, when the person taps On the way, then a new reading is sent", async () => {
    const failing = () => Promise.reject(new Error("no last place"));
    for (const none of [async () => null, failing]) {
      const phone = fake("granted", { recent: none });

      expect(await planMove("on_the_way", phone)).toEqual({ kind: "send", location: POINT });
    }
  });

  it("Given the phone doesn't answer with its place in half a second, when the person taps On the way, then a new reading is sent", async () => {
    vi.useFakeTimers();
    const phone = fake("granted", { recent: () => new Promise(() => undefined) });

    const plan = planMove("on_the_way", phone);
    await vi.advanceTimersByTimeAsync(500);

    expect(await plan).toEqual({ kind: "send", location: POINT });
  });

  it("Given location was off and the person allowed it in the phone's settings, when they tap On the way in the next 15 seconds, then a new reading is sent; later a recent place may be", async () => {
    let now = 1_000_000;
    let status: PermissionStatus = "denied";
    const real = fake("denied", { recent });
    const phone = sinceConsent({ ...real, status: async () => status }, () => now);
    expect(await planMove("on_the_way", phone)).toEqual({ kind: "denied" });

    status = "granted";
    expect(await planMove("on_the_way", phone)).toEqual({ kind: "send", location: POINT });
    now += 15_000;
    expect(await planMove("on_the_way", phone)).toEqual({ kind: "send", location: POINT });
    now += 1;
    expect(await planMove("on_the_way", phone)).toEqual({ kind: "send", location: RECENT });
  });

  it("Given location was allowed before the app opened, when the person taps On the way first, then a recent place may be sent", async () => {
    const phone = sinceConsent(fake("granted", { recent }));

    expect(await planMove("on_the_way", phone)).toEqual({ kind: "send", location: RECENT });
  });

  it("Given a place from the phone, when it is asked for, then at most 15 seconds old and good to 100 meters is asked", () => {
    expect(RECENT_PLACE).toEqual({ maxAge: 15_000, requiredAccuracy: 100 });
  });
});

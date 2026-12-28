// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Today, the tech, B900): what happens to an offer between
// the press and the answer. The rules of one answer are offerFlow's: offer-press.test.ts.
import { acceptOffer, declineOffer, getOffer, type OfferView, undoAccept } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ANN, at, DAN, NOW, offer } from "../../../test/today.fake";
import { t } from "../../i18n";
import { createOfferRail } from "./offer-rail";

const early = offer("c1", { scheduledAt: at("14:15"), sentAt: at("09:39") });
const late = offer("c2", { scheduledAt: at("16:00"), sentAt: at("09:30") });
const now = offer("c3", { scheduledAt: null, sentAt: at("09:35") });

const ok = (value: unknown = undefined) => ({ ok: true, value });
const no = (code: string, status?: number) => ({
  ok: false,
  ...(status && { status }),
  error: { code, message: "No" },
});

function open(answers: Record<string, () => unknown> = {}, kept = new Map<string, string>()) {
  const asked: string[] = [];
  let userId: string | null = ANN;
  const listeners = new Set<() => void>();
  const routes: Record<string, () => unknown> = {
    [acceptOffer.id]: () => ok({ job: {}, customer: { name: "Maria", phone: "+15125550101" } }),
    [declineOffer.id]: () => ok(),
    [undoAccept.id]: () => ok({ offer: early }),
    [getOffer.id]: () => ok({ offer: { ...early, state: "taken" } }),
    ...answers,
  };
  const deps = {
    call: (async (route: { id: string }, input: { params: { jobId: string } }) => {
      asked.push(`${route.id} ${input.params.jobId.slice(-2)}`);
      return routes[route.id]?.();
    }) as never,
    refreshSession: async () => undefined,
    session: {
      state: () =>
        (userId
          ? { status: "signed_in", session: { accessToken: "a.b.c", userId } }
          : { status: "signed_out" }) as never,
      subscribe: (listener: () => void) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
    now: Date.now,
    haptic: vi.fn(),
    reread: vi.fn(),
    zoneOf: () => "America/Chicago",
    storage: {
      getItem: async (key: string) => kept.get(key) ?? null,
      setItem: async (key: string, value: string) => void kept.set(key, value),
      removeItem: async (key: string) => void kept.delete(key),
    },
  };
  const rail = createOfferRail({ ...deps, userId: ANN });
  return {
    rail,
    asked,
    kept,
    routes,
    ...deps,
    see: async (...offers: OfferView[]) => {
      rail.see(offers);
      await vi.advanceTimersByTimeAsync(0);
    },
    shown: () => rail.shown().map(({ offer: one, state }) => `${one.jobId.slice(-2)} ${state}`),
    signIn: (person: string | null) => {
      userId = person;
      for (const listener of listeners) listener();
    },
  };
}
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("offers side by side", () => {
  it("Given three offers, then a job for now comes first, then the soonest", async () => {
    const today = open();
    expect(today.rail.isRead()).toBe(false);
    await today.see(late, early, now);
    expect(today.rail.isRead()).toBe(true);
    expect(today.shown()).toEqual(["c3 open", "c1 open", "c2 open"]);
  });
});

describe("Take it", () => {
  it("Given Take it, then the card goes, the toast says when, and the lists are read again", async () => {
    const today = open();
    await today.see(early, late);
    await today.rail.accept(early);

    expect(today.asked).toEqual(["acceptOffer c1"]);
    expect(today.shown()).toEqual(["c2 open"]);
    expect(today.rail.toast()?.text).toBe("2:15 PM is yours");
    expect(today.rail.toast()?.undo).toBe("ready");
    expect(today.haptic).toHaveBeenCalledOnce();
    expect(today.reread).toHaveBeenCalledOnce();
    await today.see(late);
    expect(today.asked).toEqual(["acceptOffer c1"]);
    await pass(5000);
    expect(today.rail.toast()).toBeNull();
  });

  it("Given Undo within 5 seconds, then the undo is sent and the offer is back", async () => {
    const today = open();
    await today.see(early);
    await today.rail.accept(early);
    await today.rail.undo();

    expect(today.asked).toEqual(["acceptOffer c1", "undoAccept c1"]);
    expect(today.shown()).toEqual(["c1 open"]);
    expect(today.rail.toast()).toBeNull();
    expect(today.reread).toHaveBeenCalledTimes(2);
  });

  it("Given the undo comes too late, then it says so and the job stays theirs", async () => {
    const today = open({ [undoAccept.id]: () => no("undo_too_late", 409) });
    await today.see(early);
    await today.rail.accept(early);
    await today.rail.undo();

    expect(today.shown()).toEqual([]);
    expect(today.rail.toast()).toEqual({ text: t("offers.undoTooLate"), undo: null });
  });

  it("Given no network for the undo, then Undo can be pressed again", async () => {
    const today = open({ [undoAccept.id]: () => no("service_unavailable") });
    await today.see(early);
    await today.rail.accept(early);
    await today.rail.undo();
    expect(today.rail.toast()).toEqual({ text: t("newJob.offline.short"), undo: "ready" });
  });

  it("Given someone else took it first, then the card says Taken and stays until OK", async () => {
    const today = open({ [acceptOffer.id]: () => no("job_taken", 409) });
    await today.see(early);
    await today.rail.accept(early);
    await today.see();
    await pass(10_000);

    expect(today.shown()).toEqual(["c1 lost"]);
    today.rail.close(early);
    expect(today.shown()).toEqual([]);
    expect(today.rail.toast()).toBeNull();
  });

  it("Given the one who was first takes it back, then the lost offer is open again", async () => {
    const today = open({ [acceptOffer.id]: () => no("job_taken", 409) });
    await today.see(early);
    await today.rail.accept(early);
    await today.see();
    expect(today.shown()).toEqual(["c1 lost"]);
    await today.see(early);
    expect(today.shown()).toEqual(["c1 open"]);
  });

  it("Given a slow undo, when they answer another offer meanwhile, then that one keeps its own Undo", async () => {
    let answer: (value: unknown) => void = () => undefined;
    const today = open({
      [undoAccept.id]: () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    });
    await today.see(early, late);
    await today.rail.accept(early);
    const undoing = today.rail.undo();
    today.rail.pass(late);
    answer(ok({ offer: early }));
    await undoing;
    await today.see(early, late);

    expect(today.rail.toast()).toEqual({ text: t("offers.passed"), undo: "ready" });
    expect(today.asked).not.toContain("declineOffer c2");
    expect(today.shown()).toEqual(["c1 open"]);
    await today.rail.undo();
    expect(today.shown()).toEqual(["c1 open", "c2 open"]);
  });

  it("Given a slow undo that fails meanwhile, then its card is not there and the newer toast stays", async () => {
    let answer: (value: unknown) => void = () => undefined;
    const today = open({
      [undoAccept.id]: () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    });
    await today.see(early, late);
    await today.rail.accept(early);
    const undoing = today.rail.undo();
    today.rail.pass(late);
    answer(no("service_unavailable"));
    await undoing;
    expect(today.rail.toast()?.text).toBe(t("offers.passed"));
  });

  it("Given the yes got through but its answer was lost, then the next read says it is theirs", async () => {
    const today = open({
      [acceptOffer.id]: () => no("service_unavailable"),
      [getOffer.id]: () => ok({ offer: { ...early, state: "accepted" } }),
    });
    await today.see(early);
    await today.rail.accept(early);
    await today.see();
    expect(today.shown()).toEqual([]);
    expect(today.rail.toast()).toMatchObject({ text: "2:15 PM is yours", undo: "ready" });
    expect(today.reread).toHaveBeenCalledOnce();
  });

  it("Given no answer, then the card stays, says so, and can be pressed again", async () => {
    const today = open({ [acceptOffer.id]: () => no("service_unavailable") });
    await today.see(early);
    await today.rail.accept(early);

    expect(today.rail.shown()[0]).toMatchObject({ busy: null, problem: t("common.noAnswer") });
  });

  it("Given two fast presses, then one answer goes out", async () => {
    const today = open();
    await today.see(early);
    void today.rail.accept(early);
    expect(today.rail.shown()[0]?.busy).toBe("accept");
    void today.rail.accept(early);
    today.rail.pass(early);
    await pass(0);
    expect(today.asked).toEqual(["acceptOffer c1"]);
  });
});

describe("Taken by someone else", () => {
  it("Given a job on the screen is taken, then its card says so and leaves after 3 seconds", async () => {
    const today = open();
    await today.see(early, late);
    await today.see(late);
    expect(today.shown()).toEqual(["c1 taken", "c2 open"]);
    await pass(2900);
    expect(today.shown()).toEqual(["c1 taken", "c2 open"]);
    await pass(200);
    expect(today.shown()).toEqual(["c2 open"]);
  });

  it("Given a finger is on it, then it waits until the finger is gone", async () => {
    const today = open();
    await today.see(early);
    await today.see();
    await pass(1000);
    today.rail.hold(early, true);
    await pass(10_000);
    expect(today.shown()).toEqual(["c1 taken"]);
    today.rail.hold(early, false);
    await pass(1900);
    expect(today.shown()).toEqual(["c1 taken"]);
    await pass(200);
    expect(today.shown()).toEqual([]);
  });

  it("Given a finger was on it before it was taken, then it waits too", async () => {
    const today = open();
    await today.see(early);
    today.rail.hold(early, true);
    await today.see();
    await pass(10_000);
    expect(today.rail.shown()[0]).toMatchObject({ state: "taken", isHeld: true });
    today.rail.hold(early, false);
    await pass(3100);
    expect(today.shown()).toEqual([]);
  });

  it("Given it is listed again while it says Taken, then it is open and stays", async () => {
    const today = open();
    await today.see(early);
    await today.see();
    await today.see(early);
    await pass(10_000);
    expect(today.shown()).toEqual(["c1 open"]);
  });

  it("Given two reads before the reason is known, then it is asked once and a finger still holds it", async () => {
    let answer: (value: unknown) => void = () => undefined;
    const today = open({
      [getOffer.id]: () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    });
    await today.see(early);
    await today.see();
    await today.see();
    answer(ok({ offer: { ...early, state: "taken" } }));
    await pass(0);
    today.rail.hold(early, true);
    await pass(10_000);
    expect(today.asked).toEqual(["getOffer c1"]);
    expect(today.shown()).toEqual(["c1 taken"]);
  });

  it("Given the offer left for another reason, or nobody knows why, then the card only goes", async () => {
    for (const answer of [ok({ offer: { ...early, state: "canceled" } }), no("not_found", 404)]) {
      const today = open({ [getOffer.id]: () => answer });
      await today.see(early);
      await today.see();
      expect(today.shown()).toEqual([]);
    }
  });

  it("Given an old list came back after an undo, then the open offer stays", async () => {
    const today = open({ [getOffer.id]: () => ok({ offer: early }) });
    await today.see(early);
    await today.see();
    expect(today.shown()).toEqual(["c1 open"]);
  });
});

describe("I can't", () => {
  it("Given I can't, then the card goes at once and the no is sent after 5 seconds", async () => {
    const today = open();
    await today.see(early, late);
    today.rail.pass(early);
    await pass(4900);

    expect(today.shown()).toEqual(["c2 open"]);
    expect(today.rail.toast()).toEqual({ text: t("offers.passed"), undo: "ready" });
    expect(today.asked).toEqual([]);
    await pass(200);
    expect(today.asked).toEqual(["declineOffer c1"]);
    expect(today.rail.toast()).toBeNull();
    expect([...today.kept.keys()]).toEqual([]);
  });

  it("Given Undo within 5 seconds, then nothing was sent and the offer is back", async () => {
    const today = open();
    await today.see(early);
    today.rail.pass(early);
    await pass(2000);
    await today.rail.undo();
    await pass(10_000);

    expect(today.asked).toEqual([]);
    expect(today.shown()).toEqual(["c1 open"]);
    expect([...today.kept.keys()]).toEqual([]);
  });

  it("Given a second no, then the first one is sent at once", async () => {
    const today = open();
    await today.see(early, late);
    today.rail.pass(early);
    await pass(1000);
    today.rail.pass(late);
    await pass(0);
    expect(today.asked).toEqual(["declineOffer c1"]);
  });

  it("Given the app closed before 5 seconds, then the no is sent the next time it opens", async () => {
    const kept = new Map<string, string>();
    const first = open({}, kept);
    await first.see(early, late);
    first.rail.pass(early);
    await pass(0);
    first.rail.stop();
    await pass(10_000);
    expect(first.asked).toEqual([]);

    const next = open({}, kept);
    await next.see(early, late);
    expect(next.asked).toEqual(["declineOffer c1"]);
    expect(next.shown()).toEqual(["c2 open"]);
    expect([...kept.keys()]).toEqual([]);
  });

  it("Given the same job was offered again since, then the old no is forgotten, not sent", async () => {
    const kept = new Map<string, string>();
    const first = open({}, kept);
    await first.see(early);
    first.rail.pass(early);
    await pass(0);
    first.rail.stop();

    const next = open({}, kept);
    await next.see({ ...early, sentAt: at("09:40") });
    expect(next.asked).toEqual([]);
    expect(next.shown()).toEqual(["c1 open"]);
    expect([...kept.keys()]).toEqual([]);
  });

  it("Given no network when it is sent, then it is sent at the next read", async () => {
    const today = open({ [declineOffer.id]: () => no("service_unavailable") });
    await today.see(early);
    today.rail.pass(early);
    await pass(5000);
    expect(today.shown()).toEqual([]);
    today.routes[declineOffer.id] = () => ok();
    await today.see(early);
    expect(today.asked).toEqual(["declineOffer c1", "declineOffer c1"]);
    expect([...today.kept.keys()]).toEqual([]);
  });

  it("Given the API refuses the no, then the card is back and says why", async () => {
    const today = open({ [declineOffer.id]: () => no("internal_error", 500) });
    await today.see(early);
    today.rail.pass(early);
    await pass(5000);
    expect(today.rail.shown()[0]?.problem).toBeTruthy();
    expect([...today.kept.keys()]).toEqual([]);
  });
});

it("Given the person leaves, then nothing of theirs shows, waits or is sent for the next one", async () => {
  const today = open();
  await today.see(early, late);
  today.rail.pass(early);
  today.signIn(DAN);
  // The same job was sent to both at the same moment.
  await today.see(early);
  await pass(10_000);
  expect(today.asked).toEqual([]);
  expect(today.shown()).toEqual([]);
  expect(today.rail.toast()).toBeNull();
});

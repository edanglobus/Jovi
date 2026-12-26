// Spec: agent-os/specs/2026-12-26-2300-location-per-tech (B802), "Phone": what the tech said about location.
import { describe, expect, it, vi } from "vitest";
import { locationAnswers } from "./location-answer";
import { locationFor, type PhoneLocation, RECENT_PLACE } from "./status-point";

vi.mock("../auth", () => ({}));

const NOW = 1_000_000;
const POINT = { lat: 40.7, lng: -74 };

function storage() {
  const kept = new Map<string, string>();
  return {
    kept,
    getItem: async (key: string) => kept.get(key) ?? null,
    setItem: async (key: string, value: string) => void kept.set(key, value),
    removeItem: async (key: string) => void kept.delete(key),
  };
}
const phone: PhoneLocation = {
  status: async () => "granted",
  ask: async () => "granted",
  current: async () => POINT,
  recent: async () => POINT,
};

describe("the answer on the phone", () => {
  it("Given a yes for one business and a no for another, then each keeps its own, and a third was not asked", async () => {
    const phoneStorage = storage();
    const of = (business: string) => locationAnswers(phoneStorage, "ann", business, () => NOW);
    await of("a").save(true);
    await of("b").save(false);

    expect([await of("a").read(), await of("b").read(), await of("c").read()]).toEqual([
      { shares: true, at: NOW },
      { shares: false, at: 0 },
      null,
    ]);
    expect(await locationAnswers(phoneStorage, "mike", "a").read()).toBeNull();
  });

  it("Given a note that can't be read, then it counts as no", async () => {
    const broken = storage();
    broken.kept.set("jovi.location.ann.a", "yes.soon");
    const locked = { ...storage(), getItem: async () => Promise.reject(new Error("locked")) };

    const answers = [locationAnswers(broken, "ann", "a"), locationAnswers(locked, "ann", "a")];

    for (const answer of answers) {
      expect(await locationFor(phone, true, answer.read).status()).toBe("unavailable");
    }
  });
});

describe("an answer that can't be saved", () => {
  it("Given a yes, when a no can't be saved, then it says so, the no counts and the yes is gone", async () => {
    const full = storage();
    await locationAnswers(full, "ann", "z").save(true);
    const locked = { ...full, setItem: async () => Promise.reject(new Error("locked")) };
    vi.spyOn(console, "warn").mockImplementation(() => undefined);

    const isSaved = await locationAnswers(locked, "ann", "z").save(false);

    expect(isSaved).toBe(false);
    expect(await locationAnswers(locked, "ann", "z").read()).toEqual({ shares: false, at: 0 });
    expect(full.kept.size).toBe(0);
  });
});

describe("a place the phone already had", () => {
  it("Given a yes said a moment ago, then a place from before it is not used; once the yes is older than such a place, it is", async () => {
    const read = async () => ({ shares: true, at: NOW });
    const readAfter = (ms: number) => locationFor(phone, true, read, () => NOW + ms).recent();

    expect(await readAfter(RECENT_PLACE.maxAge)).toBeNull();
    expect(await readAfter(RECENT_PLACE.maxAge + 1)).toEqual(POINT);
  });
});

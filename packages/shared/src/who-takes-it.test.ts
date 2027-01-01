// Spec: agent-os/specs/2026-12-23-1046-who-should-take-it (B377), "Shared rules": who can get a job that waits for a tech,
// moved here from the web's job panel so the phone's sheet asks the same techs.
// Assumed door: waitsForTech(status), freeFirst(techs),
//   freeToOffer(techs, { callerId, declined, refused, unavailable? }) -> ids,
//   refusedTechIds(details, sentIds) -> ids
import { describe, expect, it } from "vitest";
import {
  type FreeTech,
  freeFirst,
  freeThen,
  freeToOffer,
  type JobStatus,
  laterTime,
  refusedTechIds,
  soonestFirst,
  type TechFreeAt,
  type TodayTech,
  waitsForTech,
  waitUntil,
  whenFree,
} from "./index";

const tech = (id: string, parts: Partial<FreeTech> = {}): FreeTech => ({
  id,
  name: id,
  current: false,
  overlapMinutes: 0,
  freeFrom: null,
  freeUntil: null,
  jobsThatDay: 0,
  clashes: [],
  ...parts,
});
const nobody = { callerId: null, declined: [], refused: [] };

describe("who takes it, shared rules", () => {
  it("Given a new or offered job, then it waits for a tech; an accepted, on the way, arrived, done or canceled one does not", () => {
    const statuses: JobStatus[] = [
      "new",
      "offered",
      "accepted",
      "on_the_way",
      "arrived",
      "done",
      "canceled",
    ];

    const waiting = statuses.filter(waitsForTech);

    expect(waiting).toEqual(["new", "offered"]);
  });

  it("Given the techs, then free ones come first, else in the API's order, and a tech who holds the job is not free", () => {
    const techs = [
      tech("busy", { overlapMinutes: 30 }),
      tech("carlos"),
      tech("holder", { current: true }),
      tech("mike"),
    ];

    const order = freeFirst(techs).map(({ id }) => id);

    expect(order).toEqual(["carlos", "mike", "busy", "holder"]);
  });

  it("Given busy techs, the holder and free techs who are the person themselves, declined, were refused or take no offers, then only the other free techs can get the offer", () => {
    const techs = [
      tech("carlos"),
      tech("me"),
      tech("declined"),
      tech("refused"),
      tech("off"),
      tech("busy", { overlapMinutes: 1 }),
      tech("holder", { current: true }),
      tech("mike"),
    ];

    const ids = freeToOffer(techs, {
      callerId: "me",
      declined: ["declined"],
      refused: ["refused"],
      unavailable: ["off"],
    });

    expect(ids).toEqual(["carlos", "mike"]);
  });

  it("Given no list of techs who take no offers (the web), then every free tech can get the offer", () => {
    const techs = [tech("carlos"), tech("mike")];

    const ids = freeToOffer(techs, nobody);

    expect(ids).toEqual(["carlos", "mike"]);
  });

  it("Given a 400 for some techs, then the refused ids are the sent ones at techIds.<n>, each once; another path or no details gives none", () => {
    const at = (path: string) => ({ path, message: "Not available" });
    const sent = ["carlos", "mike"];

    const refused = refusedTechIds([at("techIds.1"), at("techIds.1"), at("techIds.7")], sent);
    const others = [refusedTechIds([at("businessId")], sent), refusedTechIds(undefined, sent)];

    expect(refused).toEqual(["mike"]);
    expect(others).toEqual([[], []]);
  });
});

// Spec: agent-os/specs/2026-12-23-2300-phone-who-is-free-later (B567), the (s) lines.
// Assumed door: laterTime({ when, scheduledAt, minutes }, now: Date) -> { start, minutes } | null,
//   freeThen(others, then) -> the free ones of others, waitUntil(time, now: Date) -> ms | null
const NOW = new Date("2026-12-15T15:07:00.000Z");
const START = "2026-12-15T20:00:00.000Z";

const boardTech = (id: string): TodayTech => ({
  id,
  name: id,
  phone: null,
  available: true,
  now: null,
  freeUntil: null,
});
const freeAt = (techId: string, takesOffers: boolean | null = true): TechFreeAt => ({
  techId,
  isFree: true,
  freeUntil: null,
  takesOffers,
});

describe("who is free later, shared rules", () => {
  it("Given a tech on the board who is not in the answer, or one in the answer who is not on the board, then they are not counted", () => {
    const others = [boardTech("mike"), boardTech("new")];

    const free = freeThen(others, [freeAt("mike"), freeAt("gone")]);

    expect(free.map((one) => one.id)).toEqual(["mike"]);
  });

  it("Given a free tech whose `takesOffers` is null, then they are counted; false, then they are not", () => {
    const others = [boardTech("mike"), boardTech("kim")];

    const free = freeThen(others, [freeAt("mike", null), freeAt("kim", false)]);

    expect(free.map((one) => one.id)).toEqual(["mike"]);
  });

  it("Given a later time and a job type of 45 minutes, then that UTC start and 45 are asked; given Length is 90, then 90", () => {
    const later = { when: "today", scheduledAt: START } as const;

    const asked = [45, 90].map((minutes) => laterTime({ ...later, minutes }, NOW));

    expect(asked).toEqual([
      { start: START, minutes: 45 },
      { start: START, minutes: 90 },
    ]);
  });

  it("Given Now, no time, no job type, a length under 5 or over 1440 minutes, or a time that has passed or is this moment, then nothing is asked", () => {
    const later = { when: "scheduled", scheduledAt: START, minutes: 45 } as const;

    const asked = [
      { ...later, when: "now" as const },
      { ...later, scheduledAt: null },
      { ...later, minutes: undefined },
      { ...later, minutes: 4 },
      { ...later, minutes: 1441 },
      { ...later, scheduledAt: "2026-12-15T15:00:00.000Z" },
      { ...later, scheduledAt: NOW.toISOString() },
    ].map((draft) => laterTime(draft, NOW));

    expect(asked).toEqual([null, null, null, null, null, null, null]);
  });

  it("Given a chosen time in 10 minutes, then the wait for it is 10 minutes; given one a year away, then the longest a timer holds; given a passed one or none, then there is none", () => {
    const times = [
      "2026-12-15T15:17:00.000Z",
      "2027-12-15T15:07:00.000Z",
      "2026-12-15T15:00:00.000Z",
      null,
    ];

    const waits = times.map((time) => waitUntil(time, NOW));

    expect(waits).toEqual([10 * 60_000, 2 ** 31 - 1, null, null]);
  });
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look, acceptance (B957, picture 35)
describe("who can go first", () => {
  const START = "2026-12-22T21:00:00.000Z";
  const busyTo = (time: string) => ({
    overlapMinutes: 30,
    clashes: [
      { jobId: "j", start: new Date(Date.parse(time) - 30 * 60_000).toISOString(), minutes: 30 },
    ],
  });
  const late = tech("late", busyTo("2026-12-22T23:00:00.000Z"));
  const soon = tech("soon", busyTo("2026-12-22T21:15:00.000Z"));
  const off = tech("off", { offUntil: "2026-12-24" });

  it("Given free, busy and off techs, then they stand by when they can go, and I stand after who can go as soon", () => {
    const techs = [off, late, tech("me"), soon, tech("dana")];
    const ids = (me: string | null) => soonestFirst(techs, me).map(({ id }) => id);
    expect(ids("me")).toEqual(["dana", "me", "soon", "late", "off"]);
    expect(ids(null)).toEqual(["me", "dana", "soon", "late", "off"]);
  });

  it("Given a job for now or for later, then it says free now, free at its time, or from when", () => {
    const before = new Date("2026-12-22T20:00:00.000Z");
    const after = new Date("2026-12-22T21:05:00.000Z");
    expect(whenFree(tech("a"), START, after)).toEqual({ when: "now" });
    expect(whenFree(tech("a"), START, before)).toEqual({ when: "at", time: new Date(START) });
    expect(whenFree(soon, START, after)).toEqual({
      when: "from",
      time: new Date("2026-12-22T21:15:00.000Z"),
    });
  });

  it("Given a day off, the one who has it, or a clash that is over, then there is no such time to say", () => {
    const now = new Date("2026-12-22T22:00:00.000Z");
    expect(whenFree(off, START, now)).toBeNull();
    expect(whenFree(tech("a", { current: true }), START, now)).toBeNull();
    expect(whenFree(soon, START, now)).toBeNull();
  });
});

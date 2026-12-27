// Spec: agent-os/specs/2026-12-27-1120-new-job-any-order (B858, B859), "Who gets it" and "The button".
import { describe, expect, it } from "vitest";
import {
  MAX_OFFERED_TECHS,
  missingPart,
  type PickedTech,
  shortName,
  type TechFreeAt,
  type TodayTech,
  tapTech,
  techsAt,
  techsOnPage,
} from "./index";

const tech = (id: string, parts: Partial<TodayTech> = {}): TodayTech => ({
  id,
  name: id,
  phone: null,
  available: true,
  now: null,
  freeUntil: null,
  ...parts,
});
const onJob = { now: { start: "2026-12-15T14:00:00.000Z" } as unknown as TodayTech["now"] };
const then = (techId: string, parts: Partial<TechFreeAt> = {}): TechFreeAt => ({
  techId,
  isFree: true,
  takesOffers: true,
  freeUntil: null,
  ...parts,
});
const statesOf = (rows: ReturnType<typeof techsAt>) => rows.map((row) => [row.tech.id, row.state]);
const mike: PickedTech = { id: "mike", name: "Mike" };
const dani: PickedTech = { id: "dani", name: "Dani" };
const kim: PickedTech = { id: "kim", name: "Kim" };
const isOff = (id: string) => id === "kim";

describe("Who gets it", () => {
  it("Given techs, then free ones are first, then busy, then off, each with a status", () => {
    const others = [
      tech("kim", { available: false }),
      tech("bo", onJob),
      tech("mike"),
      tech("dani"),
    ];

    const now = techsAt({ others }, "now");
    const later = techsAt({ others }, [
      then("kim"),
      then("bo", { takesOffers: false }),
      then("mike", { isFree: false }),
    ]);

    expect(statesOf(now)).toEqual([
      ["mike", "free"],
      ["dani", "free"],
      ["bo", "busy"],
      ["kim", "off"],
    ]);
    expect(statesOf(later)).toEqual([
      ["kim", "free"],
      ["dani", "unknown"],
      ["mike", "busy"],
      ["bo", "off"],
    ]);
  });

  it("Given no answer yet for the chosen time, then the techs keep their order with no state", () => {
    const rows = techsAt({ others: [tech("bo", onJob), tech("mike")] }, null);

    expect(statesOf(rows)).toEqual([
      ["bo", "unknown"],
      ["mike", "unknown"],
    ]);
  });

  it("Given a press on one tech and then another, then both are picked; given a press on a picked one, then they go", () => {
    const one = tapTech([], mike, isOff);
    const two = tapTech(one, dani, isOff);

    expect(two).toEqual([mike, dani]);
    expect(tapTech(two, mike, isOff)).toEqual([dani]);
    expect(tapTech(one, mike, isOff)).toEqual([]);
  });

  it("Given a tech who takes no offers, when pressed, then they are alone; when another is pressed after, then they go", () => {
    const alone = tapTech([mike, dani], kim, isOff);

    expect(alone).toEqual([kim]);
    expect(tapTech(alone, mike, isOff)).toEqual([mike]);
  });

  it("Given 50 picked, when one more is pressed, then nothing changes", () => {
    const full = Array.from({ length: MAX_OFFERED_TECHS }, (_, n) => ({
      id: `t${n}`,
      name: `T${n}`,
    }));

    expect(MAX_OFFERED_TECHS).toBe(50);
    expect(tapTech(full, mike, isOff)).toBe(full);
    expect(tapTech(full, { id: "t3", name: "T3" }, isOff)).toHaveLength(49);
  });

  it("Given 5 techs, then all show; given 25, then 3, up to 3 more that are picked, and the rest are counted", () => {
    const rows = Array.from({ length: 25 }, (_, n) => ({ tech: { id: `t${n}` } }));
    const ids = (page: ReturnType<typeof techsOnPage>) => page.shown.map((row) => row.tech.id);

    const few = techsOnPage(rows.slice(0, 5), []);
    const many = techsOnPage(rows, ["t1", "t9", "t11", "t20", "t21", "t22"]);

    expect([ids(few).length, few.hasMore]).toEqual([5, false]);
    expect(ids(techsOnPage(rows, []))).toEqual(["t0", "t1", "t2"]);
    expect(ids(many)).toEqual(["t0", "t1", "t2", "t9", "t11", "t20"]);
    expect([many.hasMore, many.pickedInList]).toEqual([true, 2]);
  });

  it('Given two techs called Chris, then they are "Chris W." and "Chris B."; given one, then "Mike"', () => {
    const names = ["Chris Walker", "Mike Reyes", "Chris van der Berg", "Bo"];

    expect(names.map((name) => shortName(name, names))).toEqual([
      "Chris W.",
      "Mike",
      "Chris B.",
      "Bo",
    ]);
    expect(shortName("Bo", ["Bo", "Bo"])).toBe("Bo");
  });
});

describe("The button", () => {
  it("Given an empty form, then what is missing comes in the order phone, address, job, its questions, time, who", () => {
    const problems: Record<string, string> = {
      scheduledAt: "scheduledPast",
      "customFields.door": "required",
      jobTypeId: "required",
      address: "required",
      phone: "required",
      quotedPriceCents: "priceInvalid",
    };
    const found: (string | null)[] = [];

    for (const path of ["phone", "address", "jobTypeId", "customFields.door", "scheduledAt"]) {
      found.push(missingPart(problems, true));
      delete problems[path];
    }

    expect(found).toEqual(["phone", "address", "jobType", "questions", "time"]);
    expect(missingPart(problems, true)).toBe("who");
    expect(missingPart(problems, false)).toBeNull();
  });
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Today, the owner; Web on a phone, B951): the day on a phone, in words.
// Now is noon in New York on Monday, December 28 2026.
import { describe, expect, it } from "vitest";
import type { Board, BoardJob } from "./contract/jobs";
import {
  createTranslator,
  dayBooked,
  dayNumbers,
  dayOwnRowWords,
  dayRowWords,
  dayTexts,
  dayTileSteps,
  dayTiles,
} from "./index";
import type { DayJob } from "./owner-day";

const t = createTranslator({ locale: "en-US", texts: dayTexts });
const at = (clock: string, day = "2026-12-28") =>
  new Date(`${day}T${clock}:00-05:00`).toISOString();
const one = (parts: Partial<BoardJob> = {}, rest: Partial<DayJob> = {}): DayJob => ({
  job: {
    id: "0193b6a0-7c00-7000-8000-000000000001",
    number: 1042,
    customerName: "Owen Clark",
    status: "accepted",
    urgent: false,
    scheduledAt: at("14:15"),
    jobType: { name: "Lockout", icon: "key" },
    techId: "0193b6a0-7c00-7000-8000-0000000000a1",
    techName: "Chris Lane",
    since: at("11:00"),
    offeredTo: 0,
    amountCents: null,
    address: "61 Baltusrol Way, Springfield, NJ 07081",
    ...parts,
  },
  step: "accepted",
  isMine: false,
  late: null,
  ...rest,
});
const of = {
  board: { day: "2026-12-28", timeZone: "America/New_York" },
  now: new Date(at("12:00")),
  tools: { t, span: () => "25 min", personName: (name: string | null) => name || "Removed person" },
};
const words = (...parts: Parameters<typeof one>) => dayRowWords(one(...parts), of);
const LINE = "Lockout, 61 Baltusrol Way, Springfield";

describe("the words of a job's row", () => {
  it("Given a job with a tech, then its time stands over who has it, with the day when it is not today", () => {
    expect(words()).toEqual({ line: LINE, end: { top: "2:15 PM", under: "Chris" } });
    expect(words({ scheduledAt: at("09:00", "2026-12-29") }).end?.top).toBe("Dec 29, 9:00 AM");
    expect(words({}, { isMine: true }).end).toEqual({ top: "2:15 PM" });
  });

  it("Given no tech, then the time or the wait is in the line, and nothing at the end", () => {
    const needs = { step: "needs_tech" } as const;
    expect(words({ urgent: true }, needs)).toEqual({ line: "2:15 PM, Lockout, urgent" });
    expect(words({ scheduledAt: at("11:00") }, needs)).toEqual({ line: "Waiting 25 min, Lockout" });
  });

  it("Given an offer or a late job, then the word under the time says it", () => {
    const late = { since: at("11:35"), phone: null };
    expect(words({ offeredTo: 2 }, { step: "offered" }).end?.under).toBe("Sent to 2 techs");
    expect(words({}, { late }).end).toMatchObject({
      under: "Chris, 25 min late",
      underColor: "late",
    });
    expect(words({}, { late, isMine: true }).end?.under).toBe("25 min late");
  });

  it("Given a done job, then its money stands there, or what is not paid yet; none for who may not see it", () => {
    const done = { step: "done" } as const;
    const owed = (totalCents: number | null) =>
      words({ notPaid: { totalCents } as BoardJob["notPaid"] }, done).end?.top;

    expect(words({ amountCents: 24_000 }, done).end).toEqual({ top: "$240", under: "Chris" });
    expect([owed(9_500), owed(null)]).toEqual(["$95 not paid", "Not paid yet"]);
    expect(words({}, done).end).toEqual({ under: "Chris" });
  });

  it("Given My jobs, then with a button the time and street are the line; without, the step stands in its color", () => {
    const own = one({}, { isMine: true });
    expect(dayOwnRowWords(own, of, null)).toEqual({
      line: "2:15 PM, 61 Baltusrol Way, Springfield",
    });
    expect(dayOwnRowWords(own, of, "Accepted")).toEqual({
      line: LINE,
      end: { top: "2:15 PM", under: "Accepted", underColor: "accepted" },
    });
  });
});

describe("the counts and the money", () => {
  const steps = [
    { step: "on_the_way" as const, jobs: [one()] },
    { step: "arrived" as const, jobs: [one(), one()] },
  ];

  it("Given jobs on the way and arrived, then one tile counts both and shows both", () => {
    const tiles = dayTiles({ steps, worksAlone: false }, "underWay", { t });

    expect(tiles.map(({ label, count, on }) => [label, count, on])).toEqual([
      ["Needs a tech", 0, false],
      ["Under way", 3, true],
      ["Coming up", 0, false],
      ["Done", 0, false],
    ]);
    expect(dayTileSteps("underWay")).toEqual(["on_the_way", "arrived"]);
  });

  // B996: Edan's iPhone had three tiles where the web always has "Not taken yet".
  it("Given a business of one with no job waiting, then Not taken is still there, at 0", () => {
    const [first, ...rest] = dayTiles({ steps, worksAlone: true }, null, { t });

    expect(first).toMatchObject({ id: "needsTech", label: "Not taken", count: 0 });
    expect(first?.spoken).toBe("Not taken, 0 jobs");
    expect(rest).toHaveLength(3);
  });

  it("Given someone who may not see the money, then only what is booked shows", () => {
    const board = (paidCents: number | null, leftCents: number | null) =>
      ({
        totals: { bookedCents: 157_550, paidCents, leftCents },
        revenueCents: null,
      }) as unknown as Board;

    expect(dayNumbers(board(null, null), { t })).toEqual([{ label: "Booked", value: "$1,575.50" }]);
    expect(dayNumbers(board(33_500, 97_700), { t }).at(-1)).toEqual({
      label: "Left for you",
      value: "$977",
      isTheirs: true,
    });
  });
});

// Spec: agent-os/specs/2027-01-02-0000-iphone-test-notes (B1004)
describe("Booked", () => {
  it("Given finished jobs, then Booked leaves them out; an API from before it still counts them", () => {
    const booked = { withTaxCents: 10_850, beforeTaxCents: 10_000, noPrice: 1 };
    const totals = { bookedCents: 32_550, leftCents: null, paidCents: 16_275 } as Board["totals"];

    expect(dayNumbers({ totals: { ...totals, booked }, revenueCents: 16_275 }, { t })).toEqual([
      { label: "Booked", value: "$108.50" },
      { label: "Paid so far", value: "$162.75" },
    ]);
    expect(dayBooked(totals)).toBe("$325.50");
  });

  it("Given tax, then a press turns what is left into the amount with the tax; with no tax there is nothing to press", () => {
    const left = (leftWithTaxCents: number) =>
      dayNumbers(
        {
          totals: { bookedCents: 0, leftCents: 24_300, leftWithTaxCents } as Board["totals"],
          revenueCents: 0,
        },
        { t },
      ).at(-1);

    expect(left(25_575)).toEqual({
      label: "Left for you",
      value: "$243",
      isTheirs: true,
      other: {
        label: "Left, with tax",
        value: "$255.75",
        see: "See it with tax",
        back: "See it without tax",
      },
    });
    expect(left(24_300)).not.toHaveProperty("other");
  });

  it("Given $10,000 or more, then the low card leaves the cents out so the amount stays on one line", () => {
    const totals = { bookedCents: 5_287_650, leftCents: 999_950, paidCents: 1_000_000 };

    expect(
      dayNumbers({ totals: totals as Board["totals"], revenueCents: 0 }, { t }).map(
        ({ value }) => value,
      ),
    ).toEqual(["$52,877", "$10,000", "$9,999.50"]);
  });
});

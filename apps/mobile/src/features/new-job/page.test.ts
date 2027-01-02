// Spec: agent-os/specs/2027-01-02-0945-new-job-and-who-goes (B1033): the words of New job's one page.
import { describe, expect, it } from "vitest";
import { askedState, askedWord } from "./asked-rows";
import { CHICAGO, filled, lockout, MIKE, NOW, TWO_PM } from "./fake-new-job";
import { tidyPrice, withShown } from "./form";
import { hasMoreTrouble, jobLine, moreWords, nextWords, phoneTrouble, startWords } from "./page";

const at = (iso: string) => startWords(iso, NOW, CHICAGO);

it("Given a phone, then what is wrong with it: missing digits, no number, or nothing", () => {
  expect(["512-201-44", "512-201-441", "+12", "512-201-4410", ""].map(phoneTrouble)).toEqual([
    "2 digits missing",
    "1 digit missing",
    "Check the number",
    undefined,
    undefined,
  ]);
});

describe("the time", () => {
  it("Given a start, then it is said by the business's own clock: today, tomorrow, the day, or the month too", () => {
    expect(at(TWO_PM)).toBe("Today, 2:00 PM");
    expect(at("2026-12-16T14:30:00.000Z")).toBe("Tomorrow, 8:30 AM");
    expect(at("2026-12-22T15:45:00.000Z")).toBe("Tue 22, 9:45 AM");
    expect(at("2027-01-05T15:45:00.000Z")).toMatch(/Jan 5.*, 9:45 AM$/);
  });

  it("Given the job, then Who goes says it in one line, with no gap for a price nobody said", () => {
    const line = (parts: Parameters<typeof filled>[0]) =>
      jobLine(filled(parts), { jobType: lockout, now: NOW, timeZone: CHICAGO });
    expect(line({ price: "$200" })).toBe("Lockout, now, $200");
    expect(line({ when: "scheduled", scheduledAt: TWO_PM })).toBe("Lockout, today at 2:00 PM");
    expect(line({ when: "scheduled", scheduledAt: "2026-12-22T15:45:00.000Z" })).toBe(
      "Lockout, Tue 22 at 9:45 AM",
    );
  });
});

it("Given what is behind Note and more, then the row says all of it, and nothing for what nobody set", () => {
  expect(moreWords(filled(), lockout)).toBe("");
  expect(
    moreWords(
      filled({ notes: "Dog", urgent: true, aptNote: "4B", tax: "8.5", durationMinutes: 60 }),
      lockout,
    ),
  ).toBe("Dog, Urgent, 4B, 8.5% tax, 1 hour");
  expect(moreWords(filled({ tax: "", durationMinutes: 45 }), lockout)).toBe("No tax");
});

it("Given a problem behind the row, then the row says so; a phone's is not its own", () => {
  expect(hasMoreTrouble({ customerEmail: "x" })).toBe(true);
  expect(hasMoreTrouble({ phone: "x" })).toBe(false);
});

it("Given half a phone, then the button fixes it; given none, then it is next", () => {
  expect(nextWords("phone", filled({ phone: "512" }))).toBe("Fix the phone");
  expect(nextWords("phone", filled({ phone: "" }))).toBe("Next: phone");
});

it("Given an amount, then it is written as one; anything else stays as typed", () => {
  expect(["200", "150.5", "abc", ""].map(tidyPrice)).toEqual(["$200", "$150.50", "abc", ""]);
});

it("Given what the page fills in by itself, then it is sent; a price emptied by hand stays empty", () => {
  const jobType = { ...lockout, priceMinCents: 20000, priceMaxCents: 20000 };
  const own = withShown(filled(), { jobType, customer: null });
  const emptied = withShown(filled({ isOwnPrice: true }), { jobType, customer: null });
  expect([own.price, own.leadSource, emptied.price]).toEqual(["$200", null, ""]);
});

describe("the page that waits for the first yes", () => {
  const job = {
    status: "offered" as const,
    techId: null,
    techName: null,
    openOffers: [],
    declinedTechIds: [],
  };
  it("Given a job not read yet, offered, back with nobody, taken or canceled, then the line under the name", () => {
    expect(
      [
        null,
        job,
        { ...job, status: "new" as const },
        { ...job, status: "accepted" as const, techId: MIKE, techName: "Mike Tan" },
        { ...job, status: "accepted" as const, techId: MIKE },
        { ...job, status: "canceled" as const },
      ].map((one) => {
        const { line, isWaiting } = askedState(one, false);
        return [line, isWaiting];
      }),
    ).toEqual([
      ["Waiting for the first yes", true],
      ["Waiting for the first yes", true],
      ["Nobody said yes yet", true],
      ["Mike Tan took it", false],
      ["Someone took it", false],
      ["This job is closed", false],
    ]);
  });
  it("Given one tech, then their word: asked, no, yes, or no answer", () => {
    const sentAt = NOW.toISOString();
    const open = { ...job, openOffers: [{ techId: MIKE, techName: null, sentAt }] };
    expect(
      [null, open, { ...job, declinedTechIds: [MIKE] }, { ...job, techId: MIKE }, job].map(
        (one) => askedWord(MIKE, one, false).word,
      ),
    ).toEqual(["Asked", "Asked", "Said no", "Said yes", "No answer"]);
  });
});

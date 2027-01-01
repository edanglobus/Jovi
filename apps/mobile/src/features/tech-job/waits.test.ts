// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B958): what waits on this phone, in words, and when all is sent.
import { describe, expect, it } from "vitest";
import { A, savedClose, savedMove, schedule, scheduled, workOf } from "../../../test/today.fake";
import { isAllSent } from "./all-sent";
import type { SavedAction } from "./close-outbox";
import { type WaitsOf, waitRows } from "./waits";

const ruth = scheduled("c1", "15:00", { status: "arrived", address: "27 Pine Way, Springfield" });
const AT = Date.parse("2026-12-22T22:58:00.000Z");
const refused = { code: "job_tech_changed", message: "" };
const of: WaitsOf = {
  works: new Map([[ruth.id, workOf(ruth, "Ruth Adler")]]),
  jobs: schedule([ruth]),
  userId: null,
  timeZone: "UTC",
};
const paid = {
  ...savedClose(ruth),
  savedAt: AT,
  body: { businessId: A, result: "done", amountCents: 18_000, paymentMethod: "cash" },
} as SavedAction;
const photo = (key: string, notSent: typeof refused | null = null) =>
  ({
    kind: "photo",
    key,
    businessId: A,
    jobId: ruth.id,
    body: {},
    savedAt: AT,
    notSent,
  }) as unknown as SavedAction;

describe("what waits on this phone", () => {
  it("Given a close, a step and photos of one job, then a row each with whose it is, photos together", () => {
    const move = { ...savedMove(ruth, "on_the_way"), savedAt: AT };
    expect(waitRows([paid, move, photo("p1"), photo("p2")], of)).toMatchObject([
      { title: "Ruth Adler's job, closed", line: "Cash $180, 4:58 PM", refused: null },
      { title: "Ruth Adler's job, on the way", line: "4:58 PM" },
      { title: "2 photos", line: "From Ruth Adler's job", actions: [{ key: "p1" }, { key: "p2" }] },
    ]);
  });

  it("Given a customer or a job that is not known, then the street, or no name at all", () => {
    const title = (given: Partial<WaitsOf>) => waitRows([paid], { ...of, ...given })[0]?.title;
    expect(title({ works: undefined })).toBe("27 Pine Way, closed");
    expect(title({ works: undefined, jobs: undefined })).toBe("A job, closed");
  });

  it("Given some the API refused, then they are last, with why", () => {
    const rows = waitRows([photo("p1", refused), photo("p2"), { ...paid, notSent: refused }], of);
    expect(rows.map((row) => [row.title, row.refused?.reason ?? null])).toEqual([
      ["1 photo", null],
      ["1 photo", "This job is no longer yours."],
      ["Ruth Adler's job, closed", "This job is no longer yours."],
    ]);
  });
});

describe("Everything is sent", () => {
  it("Given something waited and nothing is left, then it is said; not for a list just read, a refused one, or one still there", () => {
    expect(isAllSent([paid], [])).toBe(true);
    expect(isAllSent(undefined, [])).toBe(false);
    expect(isAllSent([], [])).toBe(false);
    expect(isAllSent([{ ...paid, notSent: refused }], [])).toBe(false);
    expect(isAllSent([paid, photo("p1")], [{ ...photo("p1"), notSent: refused }])).toBe(false);
  });
});

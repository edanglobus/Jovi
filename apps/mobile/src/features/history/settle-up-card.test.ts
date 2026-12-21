// Spec: agent-os/specs/2026-12-21-0630-settle-up-day (B195), acceptance.md "Phone: History".
// Design 268:9419 (History / Settle-up day). The API answers `settleUp { weekday, nextOn }` on
// listHistoryMonths; this words the info card. Assumed door in archive.ts:
//   settleUpCard({ data, state, canChangeDay }): the card's text, or null when there is none.
//     canChangeDay: the token gives business.manage in the business (display only)
// After a save in Business settings, saveSettleUpDay forgets the ["historyMonths", businessId]
// read (business-settings/settle-up-day.test.ts), the key useHistoryMonths asks with.
import type { HistoryMonths } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { settleUpCard } from "./archive";

const answer = (settleUp = { weekday: 5, nextOn: "2026-12-25" }): HistoryMonths => ({
  timeZone: "America/New_York",
  scope: "business",
  years: [{ year: 2026, revenueCents: 1842000, jobsDone: 142 }],
  months: [
    {
      month: "2026-12",
      revenueCents: 1842000,
      jobsDone: 142,
      averageCents: 12972,
      businessProfitCents: 987000,
      earningsCents: null,
      settlement: "open",
    },
  ],
  settleUp,
});

interface Fs {
  readFileSync(path: URL, encoding: "utf8"): string;
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as Fs;

describe("History settle-up card", () => {
  it('Given the owner and the day is Friday, when History opens, then an info card reads "This week\'s settle-up closes Fri, Dec 25. Change the day in Business settings."', () => {
    const data = answer();

    const card = settleUpCard({ data, state: "ready", canChangeDay: true });

    expect(card).toBe(
      "This week's settle-up closes Fri, Dec 25. Change the day in Business settings.",
    );
  });

  it('Given a tech, when History opens, then the info card reads only "This week\'s settle-up closes Fri, Dec 25."', () => {
    const data = { ...answer(), scope: "own" as const };

    const card = settleUpCard({ data, state: "ready", canChangeDay: false });

    expect(card).toBe("This week's settle-up closes Fri, Dec 25.");
  });

  it('Given the owner saved Monday in Business settings, when History shows next, then it reads "closes Mon, Dec 21" (it asks again, no stale day)', () => {
    const hook = fs.readFileSync(new URL("./hooks/use-history-months.ts", import.meta.url), "utf8");

    const card = settleUpCard({
      data: answer({ weekday: 1, nextOn: "2026-12-21" }),
      state: "ready",
      canChangeDay: true,
    });

    expect(hook).toContain('queryKey: ["historyMonths", businessId]');
    expect(card).toContain("closes Mon, Dec 21");
  });

  it("Given History is loading or failed, when it shows, then there is no settle-up card", () => {
    const cards = (["loading", "failed", "offline", "gone"] as const).map((state) =>
      settleUpCard({ data: undefined, state, canChangeDay: true }),
    );

    expect(cards).toEqual([null, null, null, null]);
  });
});

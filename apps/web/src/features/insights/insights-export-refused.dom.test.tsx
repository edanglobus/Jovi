// Spec: agent-os/specs/2026-12-26-0010-insights-names-gone (B691): a refused export (its count, file, queue
// or poll, or Export tech pay) drops what the cards hold, as a refused read does. On the app's own query client;
// the API and the person are fakes. A card asked again waits, so a name on screen can only be the old one.
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  B,
  banner,
  button,
  changeBusinesses,
  downloads,
  drawsOf,
  endPage,
  failed,
  freshPage,
  hold,
  longWait,
  OWNER,
  ok,
  openPage,
  payValue,
  press,
  sentTo,
  settle,
  shown,
  signIn,
  startPage,
} from "../../../test/insights-page.fake";
import { finishedValue, moneyValue, novemberOf142 } from "../../../test/owner-insights.fake";
import { callAgainValue, quiet, returningValue } from "../../../test/returning-customers.fake";
import { createQueryClient } from "../../query-client";
import { LinkProvider } from "../ui";
import { ArchivePage, ComparePage, InsightsPage } from ".";
import { EXPORT_POLL_MS } from "./insights";

vi.mock("../../api", async () => (await import("../../../test/insights-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/insights-page.fake")).fakeAuth);

const REFUSALS = ["permission_denied", "not_found", "no_business"];
const SEES_ALL = [...OWNER, "customer.view"];
/** A name of the list to call again, and an amount only the tech pay has. */
const NAME = "Nina Alvarez";
const AMOUNT = "$36,240.00";
/** What the cards of Insights ask, each with its usual answer. */
const CARDS = {
  getOwnerInsights: () => ok(finishedValue("2026-11", novemberOf142)),
  getMoneyToActOn: () => ok(moneyValue()),
  getReturningCustomers: () => ok(returningValue("2026-11")),
  listCallAgain: () => ok(callAgainValue()),
  getTechPay: () => ok(payValue("2026-11")),
};
const READS = Object.keys(CARDS) as (keyof typeof CARDS)[];
const asks = () => READS.map((id) => sentTo(id).length);
const holdsAll = () => shown().includes(NAME) && shown().includes(AMOUNT);
const holdsAny = () => shown().includes(NAME) || shown().includes(AMOUNT);

const open = (at = "/insights") =>
  openPage({ month: InsightsPage, history: ArchivePage, compare: ComparePage, LinkProvider }, at);
const pressExport = () => press(button("Export to Excel"));
const pressPayroll = () => press(button("Export tech pay"));
/** More jobs than one instant file holds, so the export is queued. */
const manyJobs = () =>
  ok({ items: [], nextCursor: null, totals: [{ businessId: A, jobs: 2480, amountCents: 1 }] });
const nextPoll = async () => {
  await act(() => vi.advanceTimersByTimeAsync(EXPORT_POLL_MS));
  await settle();
};
/**
 * From here on every card waits; what is returned answers the ask each made since. The month lands first: the
 * cards under it are off until it is back, and one that landed while off is old by then.
 */
function holdCards() {
  const waiting = READS.map((id) => [id, hold(id)] as const);
  return async () => {
    for (const [id, answer] of waiting) {
      await act(async () => answer(0, CARDS[id]()));
      await settle();
    }
  };
}

beforeEach(() => {
  startPage();
  freshPage(createQueryClient());
  signIn({ [A]: SEES_ALL });
});
afterEach(endPage);

/** Insights shows its names, then the export is pressed and `route` answers `code`. */
async function exportFails(route: string, code: string) {
  if (route === "queueJobsExport") api.answers.searchJobs = manyJobs;
  await open();
  const held = holdsAll();
  const before = asks();
  const answerCards = holdCards();
  api.answers[route] = () => failed(code);
  await pressExport();
  return { held, before, answerCards };
}

/** Insights shows its names beside a queued export, then the export's poll answers `code`. */
async function pollFails(code: string) {
  api.answers.searchJobs = manyJobs;
  await open();
  await pressExport();
  const held = holdsAll() && banner("Building your Excel file") !== undefined;
  const before = asks();
  const answerCards = holdCards();
  api.answers.getExport = () => failed(code);
  await nextPoll();
  return { held, before, answerCards };
}

/** Insights shows its names, then Export tech pay is pressed and answers `code`. */
async function payrollFails(code: string) {
  await open();
  const held = holdsAll();
  const before = asks();
  holdCards();
  api.answers.exportTechPay = () => failed(code);
  await pressPayroll();
  await longWait();
  return { held, before };
}

/** The old names are off the screen and every card was asked again, once. */
function expectNamesLeft({ held, before }: { held: boolean; before: number[] }) {
  expect(held).toBe(true);
  expect(shown()).not.toContain(NAME);
  expect(shown()).not.toContain(AMOUNT);
  expect(asks()).toEqual(before.map((count) => count + 1));
}

describe("a refused export", () => {
  it("Given Insights shows a name, when the export's job count is refused, then the names leave and no file or queue call is sent", async () => {
    const page = await exportFails("searchJobs", "permission_denied");
    await longWait();

    expectNamesLeft(page);
    expect(sentTo("searchJobs")).toHaveLength(1);
    expect(sentTo("exportJobs")).toEqual([]);
    expect(sentTo("queueJobsExport")).toEqual([]);
  });

  it("Given Insights shows a name, when the export's file is refused, then the names leave", async () => {
    const page = await exportFails("exportJobs", "permission_denied");
    await longWait();

    expectNamesLeft(page);
    expect(sentTo("exportJobs")).toHaveLength(1);
    expect(downloads).toEqual([]);
  });

  it("Given Insights shows a name, when queueing a big export is refused, then the names leave", async () => {
    const page = await exportFails("queueJobsExport", "permission_denied");
    await longWait();

    expectNamesLeft(page);
    expect(sentTo("queueJobsExport")).toHaveLength(1);
  });

  it("Given Insights shows a name, when a queued export's poll is refused, then the names leave, the poll is not sent again and the banner says \"Export didn't finish\" once the month is back", async () => {
    const page = await pollFails("permission_denied");
    const polls = sentTo("getExport").length;

    expectNamesLeft(page);
    await page.answerCards();
    await settle();
    for (let i = 0; i < 3; i += 1) await nextPoll();
    expect(banner("Export didn't finish")).toBeDefined();
    expect(sentTo("getExport")).toHaveLength(polls);
    expect(asks()).toEqual(page.before.map((count) => count + 1));
  });

  it("Given Compare shows its amounts, when its export is refused, then the amounts leave", async () => {
    await open("/insights/compare");
    // Month A's revenue, and it is nowhere else on the page.
    const amount = "$18,420";
    const held = shown().includes(amount);
    const before = sentTo("getMonthInsights").length;
    hold("getMonthInsights");
    api.answers.exportCompare = () => failed("permission_denied");

    await pressExport();
    await longWait();

    expect(held).toBe(true);
    expect(sentTo("exportCompare")).toHaveLength(1);
    expect(shown()).not.toContain(amount);
    // All that was asked for the page is asked again, once.
    expect(sentTo("getMonthInsights")).toHaveLength(before * 2);
  });

  it("Given a refused export, when the cards' next read gets a 500, then no name or amount comes back", async () => {
    await open();
    const held = holdsAll();
    for (const id of READS) api.answers[id] = () => failed("internal_error");
    api.answers.searchJobs = () => failed("permission_denied");

    await pressExport();
    const atOnce = holdsAny();
    await longWait();

    expect(held).toBe(true);
    expect(atOnce).toBe(false);
    expect(shown()).toContain("Reports couldn't load");
    expect(holdsAny()).toBe(false);
  });

  it('Given a refused export, when the cards are answered again, then they show, "Export failed" shows, and nothing more is asked', async () => {
    const { before, answerCards } = await exportFails("searchJobs", "permission_denied");
    // Before they are answered: a card that was not asked again has nothing to answer.
    expect(holdsAny()).toBe(false);

    await answerCards();
    await longWait();

    expect(holdsAll()).toBe(true);
    expect(banner("Export failed")).toBeDefined();
    expect(asks()).toEqual(before.map((count) => count + 1));
    expect(sentTo("searchJobs")).toHaveLength(1);
  });

  it("Given a card's first answer is on its way, when the export is refused and that answer then lands, then its names never show, and it is asked again once", async () => {
    const [people, pay] = [hold("listCallAgain"), hold("getTechPay")];
    api.answers.searchJobs = () => failed("permission_denied");
    await open();
    await pressExport();

    const draws = await drawsOf(() => {
      people(0, CARDS.listCallAgain());
      pay(0, CARDS.getTechPay());
    });
    await longWait();

    expect(sentTo("searchJobs")).toHaveLength(1);
    expect(`${draws}\n${shown()}`).not.toContain(NAME);
    expect(`${draws}\n${shown()}`).not.toContain(AMOUNT);
    expect(sentTo("listCallAgain")).toHaveLength(2);
    expect(sentTo("getTechPay")).toHaveLength(2);
  });
});

describe("a refused Export tech pay", () => {
  it.each(REFUSALS)(
    "Given Insights shows a name, when Export tech pay is refused with any of the three codes (`%s`), then the names leave and no file is saved",
    async (code) => {
      const page = await payrollFails(code);

      expectNamesLeft(page);
      expect(sentTo("exportTechPay")).toHaveLength(1);
      expect(downloads).toEqual([]);
    },
  );

  it("Pin: given Export tech pay fails another way (500), then the names stay and no card is asked again", async () => {
    const { held, before } = await payrollFails("internal_error");

    expect(sentTo("exportTechPay")).toHaveLength(1);
    expect(held).toBe(true);
    expect(holdsAll()).toBe(true);
    expect(asks()).toEqual(before);
  });
});

describe("an export that fails another way", () => {
  it.each([
    ["searchJobs", "500", () => exportFails("searchJobs", "internal_error")],
    ["exportJobs", "500", () => exportFails("exportJobs", "internal_error")],
    ["queueJobsExport", "500", () => exportFails("queueJobsExport", "internal_error")],
    [
      "queueJobsExport",
      "`export_too_large`",
      () => exportFails("queueJobsExport", "export_too_large"),
    ],
    [
      "queueJobsExport",
      "`too_many_exports`",
      () => exportFails("queueJobsExport", "too_many_exports"),
    ],
    ["getExport", "500", () => pollFails("internal_error")],
  ] as const)(
    "Pin: given an export or its poll fails another way (%s: %s), then the names stay and no card is asked again",
    async (route, _code, fails) => {
      const { held, before } = await fails();
      await longWait();

      expect(sentTo(route).length).toBeGreaterThan(0);
      expect(held).toBe(true);
      expect(holdsAll()).toBe(true);
      expect(asks()).toEqual(before);
    },
  );
});

describe("permissions", () => {
  it.each(REFUSALS.flatMap((code) => [["count", code] as const, ["poll", code] as const]))(
    "Given each of the three refusal codes on the count and on the poll (%s: `%s`), then the names leave the same way",
    async (step, code) => {
      const page = await (step === "count" ? exportFails("searchJobs", code) : pollFails(code));
      await longWait();

      expectNamesLeft(page);
    },
  );

  it.each([
    ["Export to Excel", "searchJobs", pressExport],
    ["Export tech pay", "exportTechPay", pressPayroll],
  ] as const)(
    "Given an export of business A is on its way and B is on screen, when A's export is refused, then B's names stay and B is not asked again, and back on A its old names don't show (%s)",
    async (_button, route, pressIt) => {
      const nameOfB = "Omar Reyes";
      const customersOfB = [quiet(9, nameOfB, 2, "2026-07-14T18:00:00.000Z")];
      api.answers.listCallAgain = ({ query }) =>
        ok(query?.businessId === B ? callAgainValue(customersOfB) : callAgainValue());
      const answer = hold(route);
      await open();
      const heldA = shown().includes(NAME);
      await pressIt();
      await changeBusinesses({ [B]: SEES_ALL });
      const before = asks();

      await act(async () => answer(0, failed("permission_denied")));
      await longWait();
      const onB = { shows: shown().includes(nameOfB), asks: asks() };
      holdCards();
      await changeBusinesses({ [A]: SEES_ALL });

      expect(sentTo(route)).toHaveLength(1);
      expect(heldA).toBe(true);
      expect(onB).toEqual({ shows: true, asks: before });
      expect(shown()).not.toContain(nameOfB);
      expect(holdsAny()).toBe(false);
    },
  );
});

// Spec: agent-os/specs/2026-12-24-1100-web-no-business (B566): Money after a refusal. The whole page on the
// app's query client, every draw looked at (test/after-refusal.fake.tsx); the API and the signed in
// person are fakes (test/jobs-page.fake.tsx). Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  askInto500,
  OnAppClient,
  REFUSALS,
  refusal,
  refuse,
  seenSince,
  serverError,
  startAppClient,
  typeInPanel,
} from "../../../test/after-refusal.fake";
import {
  A,
  api,
  auth,
  button,
  DANI,
  dialog,
  host,
  inDialog,
  moneyPreview,
  ok,
  open,
  press,
  sentTo,
  setUp,
  shown,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { MoneyPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const VIEWER = ["balance.view_own", "balance.view_all", "settlement.manage"];
const FIXER = [...VIEWER, "job.change_amount_after_close"];
const ERROR = "Money couldn't load";
const JOB = "0193b6a0-7c00-7000-8000-0000000003a1";
const SETTLEMENT = "0193b6a0-7c00-7000-8000-0000000000f1";

const list = (...items: unknown[]) => ok({ items, nextCursor: null });
const line = (n: number, cents: number) => ({
  id: `0193b6a0-7c00-7000-8000-00000000010${n}`,
  techId: DANI,
  jobId: null,
  kind: "job",
  cents,
  createdBy: null,
  createdAt: "2026-12-05T18:00:00.000Z",
  jobTypeName: "Repair",
});
const settled = {
  id: SETTLEMENT,
  businessId: A,
  techId: DANI,
  amountCents: -22_200,
  entryCount: 1,
  closedAt: "2026-12-05T18:00:00.000Z",
  closedBy: null,
};
const ask = (n: number) => ({
  id: `0193b6a0-7c00-7000-8000-00000000040${n}`,
  businessId: A,
  jobId: JOB,
  jobNumber: 1840 + n,
  jobTypeName: "Lockout",
  techId: DANI,
  techName: "Dani",
  reason: "wrong_price",
  note: null,
  createdAt: "2026-12-09T18:00:00.000Z",
  answeredAt: null,
});
/** Dani owes $416.50; one line of $300.00, one old settlement of $222.00 with a line of $99.00, one question. */
const answers = () => ({
  getCalendar: api.answers.getCalendar,
  listBalances: () =>
    ok({
      balances: [
        { techId: DANI, techName: "Dani", balanceCents: -41_650, jobs: 1, settledAt: null },
      ],
    }),
  listLedgerEntries: () => list(line(1, -30_000)),
  listSettlements: () => list(settled),
  getSettlement: () => ok({ settlement: settled, entries: [line(2, -9_900)] }),
  listFixRequests: () => list(ask(1)),
  previewJobCorrection: () => ok({ preview: moneyPreview() }),
});

const set =
  (...routes: string[]) =>
  (answer: () => unknown) => {
    for (const route of routes) api.answers[route] = answer;
  };
const Page = () => (
  <OnAppClient>
    <MoneyPage />
  </OnAppClient>
);
/** The open button of the row of this band. */
const rowButton = (band: string) =>
  [...host.querySelectorAll("table")]
    .find((one) => words(one.querySelector('th[scope="rowgroup"]')) === band)
    ?.querySelector<HTMLElement>("td button");
const questionsLine = () =>
  [...host.querySelectorAll("button")].find((one) =>
    /^\d+\+? questions? from (a )?technicians?$/.test(words(one)),
  );
const asks = () => [...(dialog()?.querySelectorAll("[data-ask]") ?? [])];

beforeEach(() => {
  setUp();
  auth.businesses = { [A]: VIEWER };
  const { getCalendar: _usual, ...rest } = answers();
  api.answers = rest;
  startAppClient();
});
afterEach(tearDown);

describe("Money: a refusal, then a 500", () => {
  it.each(REFUSALS)(
    "Given Money is refused (%s), when the next read gets a 500, then no balance, line, settlement or question shows",
    async (code) => {
      const all = set("listBalances", "listLedgerEntries", "listSettlements", "listFixRequests");
      const texts = ["$416.50", "$300.00", "$222.00", "1 question from a technician"];
      await open(<Page />);
      await press(rowButton("Settle up"));
      const held = texts.filter((text) => shown().includes(text));

      const refused = await refuse(all, code);
      await askInto500(all);

      expect(held).toEqual(texts);
      expect(refused.page).toContain(ERROR);
      expect(seenSince(texts)).toEqual([]);
    },
  );

  it.each(REFUSALS)(
    "Given a tech's lines or an old settlement are refused (%s), then their amounts leave the panel",
    async (code) => {
      const seen = [];
      for (const [band, route, amount] of [
        ["Settle up", "listLedgerEntries", "$300.00"],
        ["Settlement history", "getSettlement", "$99.00"],
      ] as const) {
        Object.assign(api.answers, { ...answers(), getCalendar: undefined });
        startAppClient();
        await open(<p />);
        await open(<Page />);
        await press(rowButton(band));
        const held = words(dialog()).includes(amount);
        const refused = await refuse(set(route), code);
        seen.push({
          band,
          held,
          stays: refused.panel.includes(amount),
          open: refused.panel.includes("Dani"),
        });
      }

      expect(seen).toEqual([
        { band: "Settle up", held: true, stays: false, open: true },
        { band: "Settlement history", held: true, stays: false, open: true },
      ]);
    },
  );

  it.each(REFUSALS)(
    "Given the next page of questions is refused (%s), then no question shows",
    async (code) => {
      let more: () => unknown = () => list(ask(3));
      api.answers.listFixRequests = ({ query }) =>
        query?.cursor === "c2" ? more() : ok({ items: [ask(1), ask(2)], nextCursor: "c2" });
      await open(<Page />);
      await press(questionsLine());
      const held = asks().length;

      const refused = await refuse(
        (answer) => {
          more = answer;
        },
        code,
        () => press(inDialog("Show more")),
      );

      expect(held).toBe(2);
      expect(refused.panel).not.toContain("Lockout");
      expect(asks()).toEqual([]);
      expect(questionsLine()).toBeUndefined();
    },
  );

  it.each(REFUSALS)(
    "Given the balances and the business day are refused (%s), when Try again is pressed once, then Money shows",
    async (code) => {
      const refused = await refuse(set("listBalances", "getCalendar"), code, () => open(<Page />));
      Object.assign(api.answers, { listBalances: answers().listBalances });
      delete api.answers.getCalendar;

      await press(button("Try again"));

      expect(refused.page).toContain(ERROR);
      expect(shown()).toContain("$416.50");
      expect(shown()).not.toContain(ERROR);
    },
  );

  it.each(REFUSALS)(
    "Given the split for a typed amount is refused (%s), when it is asked again, then no older split shows, in Money",
    async (code) => {
      auth.businesses = { [A]: FIXER };
      const { now } = moneyPreview();
      const setSplit = set("previewJobCorrection");
      setSplit(() => ok({ preview: moneyPreview({ after: { ...now, techShareCents: 6_030 } }) }));
      await open(<Page />);
      await press(questionsLine());
      await typeInPanel("New amount", "150");
      const held = words(dialog()).includes("$60.30");

      await refuse(setSplit, code, () => typeInPanel("New amount", "160"));
      await askInto500(setSplit);
      const same = seenSince(["$60.30"]);
      await press(inDialog("Try again"));

      expect(held).toBe(true);
      expect(same).toEqual([]);
      expect(seenSince(["$60.30"])).toEqual([]);
    },
  );
});

describe("Money: `no_business` is a refusal", () => {
  it('Given Money gets `no_business`, then the page shows its error, not the held rows under "Couldn\'t refresh"', async () => {
    await open(<Page />);
    const held = shown().includes("$416.50");

    const refused = await refuse(set("listBalances"), "no_business");

    expect(held).toBe(true);
    expect(refused.page).toContain(ERROR);
    expect(refused.page).not.toContain("Couldn't refresh");
    expect(refused.page).not.toContain("$416.50");
  });
});

describe("Money: a refused correction", () => {
  const reads = () =>
    ["listBalances", "listFixRequests", "previewJobCorrection"].map((id) => sentTo(id).length);
  async function acceptWith(answer: () => unknown) {
    auth.businesses = { [A]: FIXER };
    api.answers.correctJobAmount = answer;
    await open(<Page />);
    await press(questionsLine());
    await typeInPanel("New amount", "150");
    const before = reads();
    await press(inDialog("Accept and pay"));
    return reads().map((count, at) => count > (before[at] ?? 0));
  }

  it.each(REFUSALS)(
    "Given a correction is refused in Money (%s), then its words are as today and what is on screen is read again",
    async (code) => {
      const readAgain = await acceptWith(() => refusal(code));

      expect(sentTo("correctJobAmount")).toHaveLength(1);
      expect(words(dialog())).toContain("This job can't be corrected now.");
      expect(readAgain).toEqual([true, true, true]);
    },
  );

  // A guard: it holds today.
  it("Given a correction in Money gets a 500, then its words and Try again are as today (guard)", async () => {
    await acceptWith(serverError);

    expect(words(dialog())).toContain("The correction didn't save. Try again.");
    expect(inDialog("Accept and pay")?.disabled).toBe(false);
  });
});

// Spec: agent-os/specs/2026-12-24-0732-web-last-old-buttons (B588): Money, Permissions. The whole page
// with its hooks; the API and the signed in person are fakes (test/jobs-page.fake.tsx).
// Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import { onlineManager } from "@tanstack/react-query";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  auth,
  DANI,
  dialog,
  failed,
  host,
  inDialog,
  later,
  MIKE,
  moneyPreview,
  named,
  ok,
  open,
  press,
  sentTo,
  settle,
  setUp,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { variantOf } from "../../../test/v4-button.fake";
import { MoneyPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const VIEWER = ["job.view_all", "balance.view_own", "balance.view_all"];
const OWNER = [...VIEWER, "job.change_amount_after_close", "settlement.manage"];

const ask = (n: number, techId: string, techName: string) => ({
  id: `0193b6a0-7c00-7000-8000-00000000040${n}`,
  businessId: A,
  jobId: `0193b6a0-7c00-7000-8000-0000000003a${n}`,
  jobNumber: 1840 + n,
  jobTypeName: "Lockout",
  techId,
  techName,
  reason: "wrong_price",
  note: null,
  createdAt: `2026-12-2${n}T18:00:00.000Z`,
  answeredAt: null,
});
const line = (n: number) => ({
  id: `0193b6a0-7c00-7000-8000-00000000010${n}`,
  techId: DANI,
  jobId: null,
  kind: "job",
  cents: -1000 * n,
  createdBy: null,
  createdAt: "2026-12-05T18:00:00.000Z",
  jobTypeName: `Repair ${n}`,
});
const items = (all: unknown[], nextCursor: string | null = null) => ok({ items: all, nextCursor });

const openTech = async (name: string) => {
  await open(<MoneyPage />);
  const row = [...host.querySelectorAll("tbody tr")].find(
    (one) => one.querySelector("td") && words(one).includes(name),
  );
  await press(row?.querySelector("button"));
};
const openConfirm = async (name: string) => {
  await openTech(name);
  await press(inDialog("Close week"));
};
const openQuestions = async () => {
  await open(<MoneyPage />);
  await press(
    [...host.querySelectorAll("button")].find((one) => /questions? from/.test(words(one))),
  );
};
const title = () => words(dialog()?.querySelector("h2"));
const buttonsNamed = (name: string) =>
  [...(dialog()?.querySelectorAll("button") ?? [])].filter((one) => words(one) === name);
/** How often the next page was asked. */
const nextAsked = (route: string) =>
  sentTo(route).filter(({ input }) => input.query?.cursor === "c2").length;
async function goOffline() {
  vi.spyOn(window.navigator, "onLine", "get").mockReturnValue(false);
  onlineManager.setOnline(false);
  act(() => {
    window.dispatchEvent(new Event("offline"));
  });
  await settle();
}

beforeEach(() => {
  setUp();
  auth.businesses = { [A]: OWNER };
  api.answers = {
    listBalances: () =>
      ok({
        balances: [
          { techId: DANI, techName: "Dani", balanceCents: -41_650, jobs: 1, settledAt: null },
          { techId: MIKE, techName: "Mike", balanceCents: 6300, jobs: 1, settledAt: null },
        ],
      }),
    listLedgerEntries: ({ query }) =>
      query?.cursor === "c2" ? items([line(2)]) : items([line(1)], "c2"),
    listSettlements: () => items([]),
    listFixRequests: () => items([ask(2, DANI, "Dani"), ask(1, MIKE, "Mike")]),
    previewJobCorrection: () => ok({ preview: moneyPreview() }),
    closeSettlement: () => failed("internal"),
  };
});
afterEach(() => {
  tearDown();
  onlineManager.setOnline(true);
  vi.restoreAllMocks();
});

describe("the last old buttons of Money", () => {
  it("Given a tech's panel with more lines, then Show more is a v4 tertiary button, and a press asks for the next lines once", async () => {
    await openTech("Dani");
    const look = variantOf(inDialog("Show more"));

    await press(inDialog("Show more"));

    expect(nextAsked("listLedgerEntries")).toBe(1);
    expect(words(dialog())).toContain("Repair 2");
    expect(look).toBe("tertiary");
  });

  it('Given the next lines failed, then "Couldn\'t load more lines" shows with a v4 secondary Try again, and a press asks for them again', async () => {
    api.answers.listLedgerEntries = ({ query }) =>
      query?.cursor === "c2" ? failed("internal") : items([line(1)], "c2");
    await openTech("Dani");
    await press(inDialog("Show more"));
    const said = words(dialog()?.querySelector('[role="alert"]'));
    const look = variantOf(inDialog("Try again"));

    await press(inDialog("Try again"));

    expect(said).toBe("Couldn't load more lines");
    expect(nextAsked("listLedgerEntries")).toBe(2);
    expect(look).toBe("secondary");
  });

  it("Given several questions, then each has a v4 secondary Accept and pay, and a press opens that question's answer", async () => {
    await openQuestions();
    const all = buttonsNamed("Accept and pay");
    const looks = all.map((one) => variantOf(one));

    await press(all[1]);

    expect(title()).toBe("Question from Mike");
    expect(looks).toEqual(["secondary", "secondary"]);
  });

  it("Given more questions than one page, then Show more is a v4 tertiary button, and a press asks for the next ones once", async () => {
    api.answers.listFixRequests = ({ query }) =>
      query?.cursor === "c2"
        ? items([ask(1, MIKE, "Mike")])
        : items([ask(3, DANI, "Dani"), ask(2, DANI, "Dani")], "c2");
    await openQuestions();
    const look = variantOf(inDialog("Show more"));

    await press(inDialog("Show more"));

    expect(nextAsked("listFixRequests")).toBe(1);
    expect(dialog()?.querySelectorAll("[data-ask]")).toHaveLength(3);
    expect(look).toBe("tertiary");
  });

  it.each([
    ["Dani", "Dani paid me $416.50"],
    ["Mike", "I paid Mike $63.00"],
  ])(
    "Given the confirm step over a tech's lines (%s), then Cancel is v4 secondary and %s is v4 primary, in that order, and it is the panel's only primary button",
    async (name, confirm) => {
      await openConfirm(name);

      const all = [...(dialog()?.querySelectorAll("button") ?? [])];
      const step = all.filter((one) => ["Cancel", confirm].includes(words(one)));

      expect(words(dialog())).toContain("Repair 1");
      expect(step.map((one) => [words(one), variantOf(one)])).toEqual([
        ["Cancel", "secondary"],
        [confirm, "primary"],
      ]);
      expect(all.filter((one) => variantOf(one) === "primary").map(words)).toEqual([confirm]);
    },
  );

  it("Given a tech's lines can't be read, then Try again is v4 secondary beside Close week and in the confirm step, whose button stays the panel's only primary one, and a press reads the lines again", async () => {
    api.answers.listLedgerEntries = () => failed("internal");
    const primaries = () =>
      [...(dialog()?.querySelectorAll("button") ?? [])]
        .filter((one) => [variantOf(one), variantOf(one, "md")].includes("primary"))
        .map(words);
    await openTech("Dani");
    const beside = { retry: variantOf(inDialog("Try again"), "md"), primaries: primaries() };
    await press(inDialog("Close week"));
    const confirming = { retry: variantOf(inDialog("Try again"), "md"), primaries: primaries() };
    const asked = sentTo("listLedgerEntries").length;

    await press(inDialog("Try again"));

    expect(sentTo("listLedgerEntries")).toHaveLength(asked + 1);
    expect(beside).toEqual({ retry: "secondary", primaries: ["Close week"] });
    expect(confirming).toEqual({ retry: "secondary", primaries: ["Dani paid me $416.50"] });
  });

  // Green before the change too: alone, it is the view's one primary.
  it("Given a tech's lines can't be read and there is nothing to settle, then Try again stays v4 primary", async () => {
    auth.businesses = { [A]: VIEWER };
    api.answers.listLedgerEntries = () => failed("internal");

    await openTech("Dani");

    expect(variantOf(inDialog("Try again"), "md")).toBe("primary");
  });

  // Green before the change too: `settlement.manage` alone doesn't bring Close week.
  it("Given an owner with `settlement.manage` opens a tech with a balance of 0 whose lines can't be read, then Try again is v4 primary", async () => {
    api.answers.listBalances = () =>
      ok({
        balances: [{ techId: DANI, techName: "Dani", balanceCents: 0, jobs: 1, settledAt: null }],
      });
    api.answers.listLedgerEntries = () => failed("internal");

    await openTech("Dani");

    expect(inDialog("Close week")).toBeUndefined();
    expect(variantOf(inDialog("Try again"), "md")).toBe("primary");
  });

  it("Given the settle-up failed, then the v4 primary button reads Try again and a press sends it again", async () => {
    await openConfirm("Dani");
    await press(inDialog("Dani paid me $416.50"));
    const look = variantOf(inDialog("Try again"));

    await press(inDialog("Try again"));

    const [first, second, ...more] = sentTo("closeSettlement").map(({ input }) => input);
    expect(first).toBeDefined();
    expect(second).toEqual(first);
    expect(more).toEqual([]);
    expect(look).toBe("primary");
  });

  it.each([
    ["the page is offline", goOffline, 0],
    [
      "the settle-up is on its way",
      async () => {
        api.answers.closeSettlement = () => later().promise;
        await press(inDialog("Dani paid me $416.50"));
      },
      1,
    ],
  ])(
    "Given %s, then the confirm button is `disabled` and a press sends nothing, and Cancel still works",
    async (_case, turnOff, sent) => {
      await openConfirm("Dani");
      await turnOff();
      const confirm = inDialog("Dani paid me $416.50");
      const seen = { off: confirm?.disabled, look: variantOf(confirm) };

      await press(confirm);
      const afterPress = sentTo("closeSettlement").length;
      await press(inDialog("Cancel"));

      expect(afterPress).toBe(sent);
      expect(inDialog("Dani paid me $416.50")).toBeUndefined();
      expect(title()).toBe("Dani");
      expect(seen).toEqual({ off: true, look: "primary" });
    },
  );
});

describe("the last old buttons of Money, permissions", () => {
  // Green before the change too: it guards what must stay.
  it("Given someone without `job.change_amount_after_close`, then the questions show no Accept and pay; without `settlement.manage`, the tech's panel shows no confirm step, as before", async () => {
    auth.businesses = { [A]: VIEWER };
    await openQuestions();
    const questions = {
      asks: dialog()?.querySelectorAll("[data-ask]").length,
      accept: named(document, "Accept and pay"),
    };

    await openTech("Dani");

    expect(questions).toEqual({ asks: 2, accept: undefined });
    expect(title()).toBe("Dani");
    for (const name of ["Close week", "Dani paid me $416.50", "Cancel"]) {
      expect(inDialog(name), name).toBeUndefined();
    }
  });
});

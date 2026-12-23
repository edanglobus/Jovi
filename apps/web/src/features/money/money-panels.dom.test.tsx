// Spec: agent-os/specs/2026-12-23-1720-web-rest-in-side-panel (B470): Money. A balance, an old
// settlement and the questions in the shared side panel. The whole page with its hooks; the API and the
// signed in person are fakes (test/jobs-page.fake.tsx). Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  auth,
  CARLOS,
  DANI,
  dialog,
  dimmed,
  host,
  inDialog,
  isShared,
  MIKE,
  moneyPreview,
  named,
  ok,
  open,
  openButton,
  PANEL,
  press,
  room,
  settle,
  setUp,
  setWindowWidth,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { MoneyPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const balance = (techId: string, techName: string | null, balanceCents: number) => ({
  techId,
  techName,
  balanceCents,
});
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
  createdAt: "2026-12-21T18:00:00.000Z",
  answeredAt: null,
});
const settlement = {
  id: "0193b6a0-7c00-7000-8000-000000000501",
  businessId: A,
  techId: MIKE,
  amountCents: -20_000,
  entryCount: 0,
  closedAt: "2026-12-18T20:00:00.000Z",
  closedBy: null,
};
const items = (...all: unknown[]) => ok({ items: all, nextCursor: null });

const look = () => ({
  title: words(dialog()?.querySelector("h2")),
  shared: isShared(dialog()),
  dimmed: dimmed() !== null,
  room: room() !== undefined,
});
/** The open buttons of the rows with this name: the balance first, then the settlements. */
const openOf = (name: string) =>
  [...host.querySelectorAll("tbody tr")]
    .filter((row) => row.querySelector("td") && words(row).includes(name))
    .map(openButton);

beforeEach(() => {
  setUp();
  setWindowWidth(1200);
  auth.businesses = {
    [A]: [
      "job.view_all",
      "job.change_amount_after_close",
      "balance.view_own",
      "balance.view_all",
      "settlement.manage",
    ],
  };
  api.answers = {
    listBalances: () =>
      ok({
        balances: [
          balance(DANI, "Dani", -41_650),
          balance(MIKE, "Mike", 6300),
          balance(CARLOS, null, -500),
        ],
      }),
    listLedgerEntries: () => items(),
    listSettlements: () => items(settlement),
    getSettlement: () => ok({ settlement, entries: [] }),
    listFixRequests: () => items(ask(1, DANI, "Dani"), ask(2, MIKE, "Mike")),
    previewJobCorrection: () => ok({ preview: moneyPreview() }),
  };
});
afterEach(tearDown);

describe("money in the shared panel", () => {
  it("Given Money 1200 px or wider, when a tech is pressed, then the balance is in the shared panel beside the table, which keeps its room; another tech changes the panel", async () => {
    await open(<MoneyPage />);
    const before = room();

    await press(openOf("Dani")[0]);
    const danis = look();
    await press(openOf("Mike")[0]);

    expect(before).toBeUndefined();
    expect(danis).toEqual({ title: "Dani", shared: true, dimmed: false, room: true });
    expect(look()).toEqual({ title: "Mike", shared: true, dimmed: false, room: true });
    expect(document.querySelectorAll(PANEL)).toHaveLength(1);
  });

  it("Given an old settlement, when it is pressed, then it is in the shared panel beside the table, with no button but Close", async () => {
    await open(<MoneyPage />);

    await press(openOf("Mike")[1]);

    expect(look()).toMatchObject({ shared: true, dimmed: false, room: true });
    expect(words(dialog())).toContain("$200");
    const names = [...(dialog()?.querySelectorAll("button") ?? [])].map((one) =>
      one.getAttribute("aria-label"),
    );
    expect(names).toEqual(["Close"]);
  });

  it("Given more than one question, when they are opened, then the list is in the shared panel beside the page; answering one dims the page, and going back shows the list", async () => {
    await open(<MoneyPage />);

    await press(named(host, "2 questions from technicians"));
    const list = look();
    await press(inDialog("Accept and pay"));
    const answer = look();
    await press(inDialog("Cancel"));

    const beside = { title: "Questions from technicians", shared: true, dimmed: false, room: true };
    expect(list).toEqual(beside);
    expect(answer).toMatchObject({ shared: true, dimmed: true });
    expect(answer.title).toMatch(/^Question from (Dani|Mike)$/);
    expect(look()).toEqual(beside);
  });

  it("Given the only question is open, when Cancel is pressed, then the panel closes and the focus is back on the line that opened it", async () => {
    api.answers.listFixRequests = () => items(ask(1, DANI, "Dani"));
    await open(<MoneyPage />);
    const line = named(host, "1 question from a technician");
    line?.focus();
    await press(line);
    const answer = look();

    await press(inDialog("Cancel"));
    await settle();

    expect(answer).toMatchObject({ title: "Question from Dani", dimmed: true });
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(line);
  });

  it.each([
    ["the questions", () => named(host, "2 questions from technicians")],
    ["an old settlement", () => openOf("Mike")[1]],
  ])(
    "Given %s beside the table, then Last settled and Settle up may leave the table, and a press on a tech opens their balance with Close week",
    async (_case, opener) => {
      await open(<MoneyPage />);
      const leaves = (one: Element | null | undefined) =>
        one?.closest("th, td")?.className.includes("min-[1200px]:@max-") ?? false;
      const parts = () => {
        const row = openOf("Dani")[0]?.closest("tr") ?? null;
        const last = [...host.querySelectorAll("th")].find((one) => words(one) === "Last settled");
        const action = row && named(row, "Settle up with Dani");
        return { lastSettled: leaves(last), settleUp: leaves(action) };
      };
      const alone = parts();
      await press(opener());
      const beside = parts();

      await press(openOf("Dani")[0]);

      expect(alone).toEqual({ lastSettled: false, settleUp: false });
      expect(beside).toEqual({ lastSettled: true, settleUp: true });
      expect(look()).toMatchObject({ title: "Dani", dimmed: false, room: true });
      expect(inDialog("Close week")).toBeDefined();
    },
  );

  // Was in removed-person.test.tsx (B283).
  it("Given a tech whose name was erased, when their balance is opened, then the panel names Removed person", async () => {
    await open(<MoneyPage />);

    await press(openOf("Removed person")[0]);

    expect(look()).toMatchObject({ title: "Removed person", shared: true });
    expect(words(dialog())).toContain("Removed person owes you");
  });
});

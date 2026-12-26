// Specs: agent-os/specs/2026-12-25-1832-web-notices-and-dates (B605) and, for the same tick,
// agent-os/specs/2026-12-26-0010-insights-names-gone (B691): what a refusal drops in Insights. A
// queued export stays as it is, an answer that was on its way is dropped and asked for again. On the app's
// own query client; the API and the person are fakes, and the test lets each held answer go.
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  B,
  banner,
  buildingExport,
  button,
  changeBusinesses,
  drawsOf,
  endPage,
  failed,
  freshPage,
  hold,
  longWait,
  never,
  OWNER,
  ok,
  openPage,
  payValue,
  press,
  sameTick,
  sentTo,
  settle,
  shown,
  signIn,
  startPage,
} from "../../../test/insights-page.fake";
import { callAgainValue } from "../../../test/returning-customers.fake";
import { createQueryClient } from "../../query-client";
import { LinkProvider } from "../ui";
import { ArchivePage, ComparePage, InsightsPage, ReturningCustomersPage } from ".";
import { EXPORT_POLL_MS } from "./insights";

vi.mock("../../api", async () => (await import("../../../test/insights-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/insights-page.fake")).fakeAuth);

const REFUSALS = ["permission_denied", "not_found", "no_business"];
const CARDS_FAILED = ["Customers who come back couldn't load", "Tech pay couldn't load"];
const SEES_ALL = [...OWNER, "customer.view"];
/** A name of the list to call again, and an amount only the tech pay has. */
const NAME = "Nina Alvarez";
const AMOUNT = "$36,240.00";
/** The two cards whose answers are on their way. */
const LATE = ["listCallAgain", "getTechPay"];
const asks = (ids: string[]) => ids.map((id) => sentTo(id).length);

const open = (at = "/insights") =>
  openPage(
    {
      month: InsightsPage,
      history: ArchivePage,
      compare: ComparePage,
      customers: ReturningCustomersPage,
      LinkProvider,
    },
    at,
  );

let client: ReturnType<typeof createQueryClient>;
beforeEach(() => {
  startPage();
  client = createQueryClient();
  freshPage(client);
  signIn({ [A]: SEES_ALL });
});
afterEach(endPage);

describe("a queued export, when another read of the business is refused", () => {
  const exportIn = (state: string) => () =>
    ok({ export: { ...buildingExport("x", A), state }, link: null });
  const building = () => banner("Building your Excel file") !== undefined;

  /** One card failed, so its Try again asks that read alone; then a big export is queued. */
  async function queueBesideFailedCard() {
    api.answers.listCallAgain = () => failed("internal_error");
    api.answers.searchJobs = () =>
      ok({ items: [], nextCursor: null, totals: [{ businessId: A, jobs: 2480, amountCents: 1 }] });
    await open();
    await longWait();
    await press(button("Export to Excel"));
  }
  async function refuseTheCard() {
    const before = sentTo("listCallAgain").length;
    api.answers.listCallAgain = () => failed("permission_denied");
    await press(button("Try again"));
    expect(sentTo("listCallAgain")).toHaveLength(before + 1);
  }
  const nextTurn = async () => {
    await act(() => vi.advanceTimersByTimeAsync(EXPORT_POLL_MS));
    await settle();
  };

  // Ready has no banner of its own on this page: "Building" is gone and Export to Excel is on.
  it("Given a queued export that is ready, when another read of the business is refused, then it is still ready, Export to Excel stays on and the export is not asked again", async () => {
    await queueBesideFailedCard();
    const wasBuilding = building();
    api.answers.getExport = exportIn("ready");
    await nextTurn();
    const ready = { building: building(), asks: sentTo("getExport").length };
    // An ask from here on would show "Building" again.
    api.answers.getExport = exportIn("building");

    await refuseTheCard();
    await nextTurn();

    expect(wasBuilding).toBe(true);
    expect(ready.building).toBe(false);
    expect(sentTo("getExport")).toHaveLength(ready.asks);
    expect(building()).toBe(false);
    expect(button("Export to Excel")?.disabled).toBe(false);
  });

  it("Given a queued export still building, when another read is refused, then it is asked at its next turn, not at once, and its end still shows", async () => {
    await queueBesideFailedCard();
    const before = sentTo("getExport").length;

    await refuseTheCard();
    const atOnce = sentTo("getExport").length;
    const stillBuilding = building();
    api.answers.getExport = exportIn("failed");
    await nextTurn();

    expect(before).toBeGreaterThan(0);
    expect(atOnce).toBe(before);
    expect(stillBuilding).toBe(true);
    expect(sentTo("getExport")).toHaveLength(before + 1);
    expect(banner("Export didn't finish")).toBeDefined();
  });
});

describe("a card's first answer on its way, when another read of the business is refused", () => {
  /** Both cards wait for their first answer; the money card's read is refused; then both land. */
  async function landLate(code = "permission_denied") {
    const [people, pay] = [hold("listCallAgain"), hold("getTechPay")];
    const money = hold("getMoneyToActOn");
    await open();
    const first = asks(LATE);
    await act(async () => money(0, failed(code)));
    await settle();
    const draws = await drawsOf(() => {
      people(0, ok(callAgainValue()));
      pay(0, ok(payValue("2026-12")));
    });
    return { people, pay, first, draws };
  }

  it.each(REFUSALS)(
    "Given `%s` as the refusal, when that answer then lands, then its names and amounts never show, and it is asked again once",
    async (code) => {
      const { first, draws } = await landLate(code);
      await longWait();

      expect(first).toEqual([1, 1]);
      expect(draws).not.toContain(NAME);
      expect(draws).not.toContain(AMOUNT);
      expect(asks(LATE)).toEqual([2, 2]);
    },
  );

  it("Given that second ask is answered, then the card shows it", async () => {
    const { people, pay } = await landLate();

    await act(async () => {
      people(1, ok(callAgainValue()));
      pay(1, ok(payValue("2026-12")));
    });
    await longWait();

    expect(shown()).toContain(NAME);
    expect(shown()).toContain(AMOUNT);
    expect(asks(LATE)).toEqual([2, 2]);
  });

  it.each(["permission_denied", "internal_error"])(
    "Given that second ask is refused or fails (%s), then the card says so with no name or amount",
    async (code) => {
      const { people, pay } = await landLate();
      // The client's more tries of a 500 get one too.
      for (const id of LATE) api.answers[id] = () => failed(code);

      const draws = await drawsOf(() => {
        people(1, failed(code));
        pay(1, failed(code));
      });
      await longWait();

      for (const line of CARDS_FAILED) expect(shown()).toContain(line);
      expect(`${draws}\n${shown()}`).not.toContain(NAME);
      expect(`${draws}\n${shown()}`).not.toContain(AMOUNT);
    },
  );

  it("Given business B's answer is on its way, when a read of A is refused, then B's answer shows and is not asked again", async () => {
    const money = hold("getMoneyToActOn");
    await open();
    api.answers.getMoneyToActOn = () => failed("internal_error");
    const people = hold("listCallAgain");
    await changeBusinesses({ [B]: SEES_ALL });
    const before = shown().includes(NAME);
    await act(async () => money(0, failed("permission_denied")));
    await settle();

    await act(async () => people(0, ok(callAgainValue())));
    await longWait();

    expect(before).toBe(false);
    expect(shown()).toContain(NAME);
    const ofB = sentTo("listCallAgain").filter((query) => query?.businessId === B);
    expect(ofB).toHaveLength(1);
  });

  it("Given that card left the screen, when its answer lands, then it is not asked again, and the answer doesn't show when the card is back", async () => {
    const [people, money] = [hold("listCallAgain"), hold("getMoneyToActOn")];
    await open();
    for (const id of ["listCallAgain", "getMoneyToActOn"]) api.answers[id] = never;
    const ofA = () => sentTo("listCallAgain").filter((query) => query?.businessId === A).length;
    await changeBusinesses({ [B]: SEES_ALL });

    await act(async () => money(0, failed("permission_denied")));
    await act(async () => people(0, ok(callAgainValue())));
    await longWait();
    const away = ofA();
    await changeBusinesses({ [A]: SEES_ALL });

    expect(away).toBe(1);
    expect(ofA()).toBe(2);
    expect(shown()).not.toContain(NAME);
  });
});

describe("a card's answer in the same tick as another read's refusal", () => {
  type Order = "just before" | "just after";
  /**
   * The answer comes just before or just after the refusal, with this many steps (microtasks) between. An
   * answer is checked, then saved a few steps later: a refusal between the two was missed. Which step that is
   * hangs on how deep each call is wrapped, so every one near it is tried.
   */
  const BEFORE = [0, 1, 2, 3].map((steps) => ["just before", steps] as const);
  const AFTER = [0, 1, 2, 3, 4, 5, 6].map((steps) => ["just after", steps] as const);
  const inOrder = (order: Order, steps: number, answer: () => void, refusal: () => void) =>
    order === "just before" ? sameTick(answer, steps, refusal) : sameTick(refusal, steps, answer);

  /** Both cards wait for their first answer, and land in the tick of the refusal of `refuseBy`. */
  async function landWith(order: Order, steps: number, refuseBy: "read" | "count") {
    const [people, pay] = [hold("listCallAgain"), hold("getTechPay")];
    const refuse = hold(refuseBy === "read" ? "getMoneyToActOn" : "searchJobs");
    await open();
    if (refuseBy === "count") await press(button("Export to Excel"));
    const first = asks(LATE);
    const land = () => {
      people(0, ok(callAgainValue()));
      pay(0, ok(payValue("2026-12")));
    };
    const draws = await drawsOf(() =>
      inOrder(order, steps, land, () => refuse(0, failed("permission_denied"))),
    );
    await longWait();
    return { first, draws: `${draws}\n${shown()}` };
  }
  const expectDropped = ({ first, draws }: Awaited<ReturnType<typeof landWith>>) => {
    expect(first).toEqual([1, 1]);
    expect(draws).not.toContain(NAME);
    expect(draws).not.toContain(AMOUNT);
    expect(asks(LATE)).toEqual([2, 2]);
  };

  it.each(BEFORE)(
    "Given a card's first answer lands in the same tick as another read's refusal, %s it (%i steps), then its names never show, and it is asked again once",
    async (order, steps) => {
      const landed = await landWith(order, steps, "read");

      expectDropped(landed);
    },
  );

  it.each(AFTER)(
    "Pin: given the same with the answer %s the refusal (%i steps), then its names never show, and it is asked again once",
    async (order, steps) => {
      const landed = await landWith(order, steps, "read");

      expectDropped(landed);
    },
  );

  it.each([...BEFORE, ...AFTER])(
    "Given a card's first answer lands in the same tick as a refused export count (%s it, %i steps), then its names never show, and it is asked again once",
    async (order, steps) => {
      const landed = await landWith(order, steps, "count");

      expectDropped(landed);
    },
  );

  it.each([...BEFORE, ...AFTER])(
    "Given a held card's reload is answered in the same tick as another read's refusal (%s it, %i steps), then its names leave, and nothing is asked in a loop",
    async (order, steps) => {
      await open();
      const held = shown().includes(NAME);
      const [people, money] = [hold("listCallAgain"), hold("getMoneyToActOn")];
      const before = sentTo("listCallAgain").length;
      act(() => void client.invalidateQueries());
      await settle();

      await drawsOf(() =>
        inOrder(
          order,
          steps,
          () => people(0, ok(callAgainValue())),
          () => money(0, failed("permission_denied")),
        ),
      );
      await longWait();

      expect(held).toBe(true);
      expect(shown()).not.toContain(NAME);
      // The reload, and once more for the refusal.
      expect(sentTo("listCallAgain")).toHaveLength(before + 2);
    },
  );
});

describe("a reload that another read's refusal replaced", () => {
  it("Given the card's newer ask is answered, when its old ask is then refused, then its name leaves the screen, and it is asked once more, not in a loop", async () => {
    await open();
    const [people, money] = [hold("listCallAgain"), hold("getMoneyToActOn")];
    const before = sentTo("listCallAgain").length;
    const since = () => sentTo("listCallAgain").length - before;
    act(() => void client.invalidateQueries());
    await settle();
    await act(async () => money(0, failed("permission_denied")));
    await settle();
    await act(async () => people(1, ok(callAgainValue())));
    await settle();
    const newer = { shows: shown().includes(NAME), asks: since() };

    await act(async () => people(0, failed("permission_denied")));
    await settle();
    const afterOld = { shows: shown().includes(NAME), asks: since() };
    await act(async () => people(2, failed("permission_denied")));
    await longWait();

    expect(newer).toEqual({ shows: true, asks: 2 });
    expect(afterOld).toEqual({ shows: false, asks: 3 });
    expect(since()).toBe(3);
    expect(shown()).toContain(CARDS_FAILED[0]);
    expect(shown()).not.toContain(NAME);
  });
});

describe("every read refused at the same moment", () => {
  const READS = ["getOwnerInsights", "getMoneyToActOn", "getReturningCustomers", ...LATE];
  /** Every ask is refused after the same wait, so they land together. */
  const refuseAll = () => {
    for (const id of READS) {
      api.answers[id] = () =>
        new Promise((resolve) => setTimeout(() => resolve(failed("permission_denied")), 20));
    }
  };

  it.each(["/insights", "/insights/customers"])(
    "Given every read is refused at the same moment, on first load and on a reload, then nothing is asked in a loop (%s)",
    async (at) => {
      const usual = { ...api.answers };
      refuseAll();
      await open(at);
      await longWait();
      const first = asks(READS);
      api.answers = usual;
      client = createQueryClient();
      freshPage(client);
      await open(at);
      const held = shown().includes(NAME);
      const before = asks(READS);
      refuseAll();

      act(() => void client.invalidateQueries());
      await longWait();
      const reloaded = asks(READS).map((count, index) => count - (before[index] ?? 0));

      expect(Math.max(...first)).toBe(1);
      expect(held).toBe(true);
      // In the reload, and once more for another read's refusal that found it held.
      expect(Math.max(...reloaded)).toBeLessThanOrEqual(2);
      expect(shown()).toContain("Reports couldn't load");
      expect(shown()).not.toContain(NAME);
    },
  );
});

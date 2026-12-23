// B317 acceptance, phone side: the tech's My settle-ups screen. The API answers only the caller's
// own balance and settle-ups; this builds the asks, the words and the states.
// Spec: agent-os/specs/2026-12-21-1030-tech-my-settle-ups
import {
  type BusinessActions,
  type ListedBalance,
  listBalances,
  listHistoryMonths,
  listSettleUps,
  type SettleUp,
  type SettleUpDay,
  type SettleUpsPage,
} from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  askMySettleUpDay,
  askMySettleUps,
  canOpenMySettleUps,
  mySettleUpsHeader,
  mySettleUpsLookBack,
  mySettleUpsRoute,
  mySettleUpsState,
  mySettleUpsStateCard,
  pastRowRoute,
  pastSection,
  rightNowCard,
  rightNowRoute,
} from "./my-settle-ups";
import { settleUpRoute } from "./settle-ups";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-000000000001";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const AVI = "0193b6a0-7c00-7000-8000-0000000000a0";
const ZONE = "America/New_York";
const BRIGHT_HOME = "Bright Home";
// Monday, Dec 21, 2026, 10:00 in America/New_York.
const NOW = new Date("2026-12-21T15:00:00Z");
const FRIDAY: SettleUpDay = { weekday: 5, nextOn: "2026-12-25" } as SettleUpDay;
const MONDAY: SettleUpDay = { weekday: 1, nextOn: "2026-12-21" } as SettleUpDay;

const TECH = ["balance.view_own"] as const;
const OWNER = ["balance.view_own", "balance.view_all", "business.manage"] as const;
const DISPATCHER = ["job.create"] as const;

const businesses = (map: Record<string, readonly string[]>) => map as unknown as BusinessActions;

let counter = 0;
const settleUp = (parts: Partial<SettleUp> = {}): SettleUp => {
  counter += 1;
  return {
    id: `0193b6a0-7c00-7000-8000-${String(0xd00 + counter).padStart(12, "0")}`,
    businessId: BUSINESS,
    techId: DANI,
    techName: "Dani",
    amountCents: 41650,
    entryCount: 9,
    jobs: 9,
    firstMoveAt: "2026-12-07T15:00:00.000Z",
    // Dec 12, 17:00 in New York.
    closedAt: "2026-12-12T22:00:00.000Z",
    closedBy: AVI,
    ...parts,
  };
};

const page = (items: SettleUp[], nextCursor: string | null = null): SettleUpsPage => ({
  items,
  nextCursor,
  timeZone: ZONE,
  techs: [{ techId: DANI, name: "Dani" }],
});

const balance = (techId: string, balanceCents: number): ListedBalance => ({
  techId,
  techName: techId === DANI ? "Dani" : "Mike",
  balanceCents,
  jobs: 1,
  settledAt: null,
});

const rightNow = (
  parts: Partial<Parameters<typeof rightNowCard>[0]> = {},
): ReturnType<typeof rightNowCard> =>
  rightNowCard({
    balances: [balance(DANI, -41650)],
    userId: DANI,
    businessName: BRIGHT_HOME,
    settleUpDay: FRIDAY,
    lastClosedAt: "2026-12-12T22:00:00.000Z",
    timeZone: ZONE,
    ...parts,
  });

const past = (pages: SettleUpsPage[], businessName: string | null = BRIGHT_HOME) =>
  pastSection({ pages, userId: DANI, businessName, now: NOW });

/** Stands in for api.call: keeps what was asked and answers in turn. */
function fakeCall(answers: unknown[] = []) {
  const asked: { routeId: string; input: unknown }[] = [];
  const call = async (route: { id: string }, input: unknown) => {
    asked.push({ routeId: route.id, input });
    return { ok: true as const, value: answers.shift() ?? ({} as unknown) };
  };
  return { asked, call };
}

const ready = {
  isPending: false,
  errorCode: null,
  offline: false,
  balanceCents: -41650,
  settleUpCount: 2,
};

describe("My settle-ups entry", () => {
  it('Given a tech (holds `balance.view_own`, not `balance.view_all`), when the Money tab shows, then a "My settle-ups" link shows and opens My settle-ups', () => {
    const tech = businesses({ [BUSINESS]: TECH });

    const businessId = canOpenMySettleUps(tech);

    expect(businessId).toBe(BUSINESS);
    expect(mySettleUpsRoute()).toEqual({ pathname: "/settle-ups/mine" });
  });

  it('Given an owner (holds `balance.view_all`), when the Money tab shows, then there is no "My settle-ups" link (they keep the Settle-ups link)', () => {
    const owner = businesses({ [BUSINESS]: OWNER });

    const businessId = canOpenMySettleUps(owner);

    expect(businessId).toBeNull();
  });

  it('Given a dispatcher (no `balance.view_own`), when the Money tab shows, then there is no "My settle-ups" link', () => {
    const dispatcher = businesses({ [BUSINESS]: DISPATCHER });

    const businessId = canOpenMySettleUps(dispatcher);

    expect(businessId).toBeNull();
  });
});

describe("My settle-ups header", () => {
  it('Given My settle-ups, when it shows, then it reads "Money · only your own", "My settle-ups" and "Every time you and Bright Home squared up. Tap one to see the jobs in it."', () => {
    const header = mySettleUpsHeader(BRIGHT_HOME);

    expect(header).toEqual({
      eyebrow: "Money · only your own",
      title: "My settle-ups",
      subtitle: "Every time you and Bright Home squared up. Tap one to see the jobs in it.",
    });
  });
});

describe("Right now", () => {
  it('Given Dani\'s balance is -41650 and the settle-up day is Friday, when the screen shows, then the Right now card reads "You owe Bright Home", "$416.50" and "Settle on Fri, Dec 25"', () => {
    const card = rightNow();

    expect(card.title).toBe("Right now");
    expect(card.label).toBe("You owe Bright Home");
    expect(card.amount).toBe("$416.50");
    expect(card.settleOn).toBe("Settle on Fri, Dec 25");
  });

  it('Given Dani\'s balance is 21000, when the screen shows, then the card reads "Bright Home owes you" and "$210.00"', () => {
    const card = rightNow({ balances: [balance(DANI, 21000)] });

    expect(card.label).toBe("Bright Home owes you");
    expect(card.amount).toBe("$210.00");
  });

  it('Given Dani\'s balance is 0, when the screen shows, then the card reads "All settled" and shows no amount', () => {
    const card = rightNow({ balances: [balance(DANI, 0)] });

    expect(card.label).toBe("All settled");
    expect(card.amount).toBeNull();
  });

  it("Given Dani's last settle-up closed Dec 12 (business time zone), when the screen shows, then the card's subtitle reads \"Since the last settle-up on Dec 12\"", () => {
    // 03:00Z on Dec 13 is still Dec 12 in New York.
    const card = rightNow({ lastClosedAt: "2026-12-13T03:00:00.000Z" });

    expect(card.since).toBe("Since the last settle-up on Dec 12");
  });

  it('Given Dani has no settle-up yet, when the screen shows, then the card has no "Since" line', () => {
    const card = rightNow({ lastClosedAt: null });

    expect(card.since).toBeNull();
  });

  it('Given the owner changed the day to Monday, when the screen shows next, then it reads "Settle on Mon, Dec 21" (asked again, no stale day)', async () => {
    const { asked, call } = fakeCall([{ settleUp: FRIDAY }, { settleUp: MONDAY }]);
    await askMySettleUpDay(call, BUSINESS);

    const answer = (await askMySettleUpDay(call, BUSINESS)) as { value: { settleUp: SettleUpDay } };
    const card = rightNow({ settleUpDay: answer.value.settleUp });

    expect(asked).toEqual([
      { routeId: listHistoryMonths.id, input: { query: { businessId: BUSINESS } } },
      { routeId: listHistoryMonths.id, input: { query: { businessId: BUSINESS } } },
    ]);
    expect(card.settleOn).toBe("Settle on Mon, Dec 21");
  });

  it('Given the business name did not load, when the card shows, then it reads "You owe the business" / "The business owes you"', () => {
    const owes = rightNow({ businessName: null });
    const owed = rightNow({ businessName: null, balances: [balance(DANI, 21000)] });

    expect(owes.label).toBe("You owe the business");
    expect(owed.label).toBe("The business owes you");
  });

  it("Given Dani taps the Right now row, when it opens, then the Money tab shows with Dani's balance and lines", () => {
    const route = rightNowRoute();

    expect(route).toEqual({ pathname: "/money" });
  });
});

describe("Past", () => {
  it('Given Dani\'s settle-ups closed Dec 12 and Dec 5, when the screen shows, then the Past card reads "Past", "Newest first" and lists Dec 12 then Dec 5', () => {
    const dec12 = settleUp();
    const dec5 = settleUp({
      amountCents: -30150,
      firstMoveAt: "2026-11-30T15:00:00.000Z",
      closedAt: "2026-12-05T22:00:00.000Z",
    });

    const section = past([page([dec12, dec5])]);

    expect(section.title).toBe("Past");
    expect(section.subtitle).toBe("Newest first");
    expect(section.rows.map((row) => row.id)).toEqual([dec12.id, dec5.id]);
    expect(section.rows.map((row) => row.title.split(" · ")[0])).toEqual(["Dec 12", "Dec 5"]);
  });

  it('Given a settle-up closed Dec 12 with `amountCents` 41650 over 9 jobs from Dec 7, when shown, then the row reads "Dec 12 · Bright Home paid you", "9 jobs · Dec 7–12" and "$416.50"', () => {
    const item = settleUp({ amountCents: 41650, jobs: 9 });

    const [row] = past([page([item])]).rows;

    expect(row?.title).toBe("Dec 12 · Bright Home paid you");
    expect(row?.period).toBe("9 jobs · Dec 7–12");
    expect(row?.amount).toBe("$416.50");
  });

  it('Given a settle-up with `amountCents` -30150, when shown, then the row reads "Dec 5 · You paid Bright Home" and "$301.50"', () => {
    const item = settleUp({
      amountCents: -30150,
      firstMoveAt: "2026-11-30T15:00:00.000Z",
      closedAt: "2026-12-05T22:00:00.000Z",
    });

    const [row] = past([page([item])]).rows;

    expect(row?.title).toBe("Dec 5 · You paid Bright Home");
    expect(row?.amount).toBe("$301.50");
  });

  it('Given a settle-up with `amountCents` 0, when shown, then the row reads "Dec 5 · All settled" and "$0.00"', () => {
    const item = settleUp({
      amountCents: 0,
      firstMoveAt: "2026-11-30T15:00:00.000Z",
      closedAt: "2026-12-05T22:00:00.000Z",
    });

    const [row] = past([page([item])]).rows;

    expect(row?.title).toBe("Dec 5 · All settled");
    expect(row?.amount).toBe("$0.00");
  });

  it('Given a settle-up closed in 2025, when shown, then its day reads "Dec 12, 2025"', () => {
    const item = settleUp({
      firstMoveAt: "2025-12-07T15:00:00.000Z",
      closedAt: "2025-12-12T22:00:00.000Z",
    });

    const [row] = past([page([item])]).rows;

    expect(row?.title).toBe("Dec 12, 2025 · Bright Home paid you");
  });

  it("Given more pages, when Dani scrolls to the end, then the next page loads under the same Past card", async () => {
    const { asked, call } = fakeCall();
    const first = page([settleUp()], "next-page");
    const second = page([
      settleUp({ firstMoveAt: "2026-11-30T15:00:00.000Z", closedAt: "2026-12-05T22:00:00.000Z" }),
    ]);

    await askMySettleUps(call, BUSINESS, "next-page");
    const section = past([first, second]);

    expect(asked).toEqual([
      {
        routeId: listSettleUps.id,
        input: { query: { businessId: BUSINESS, cursor: "next-page" } },
      },
    ]);
    expect(section.rows).toHaveLength(2);
    expect(section.title).toBe("Past");
  });

  it("Given Dani taps a past row, when it opens, then One settle-up shows that settle-up", () => {
    const item = settleUp();
    const [row] = past([page([item])]).rows;

    const route = pastRowRoute(row?.id ?? "", BUSINESS);

    expect(route).toEqual({
      pathname: settleUpRoute(item.id).pathname,
      params: { settlementId: item.id, businessId: BUSINESS, side: "mine" },
    });
  });
});

describe("My settle-ups states (design states-earnings)", () => {
  it('Given no settle-up and a balance of 0, when the screen shows, then only "No settlements in this period" and "You have no settlements in this period." show (no Right now card, no button)', () => {
    const state = mySettleUpsState({ ...ready, balanceCents: 0, settleUpCount: 0 });

    const card = mySettleUpsStateCard(state);

    expect(state).toBe("empty");
    expect(card).toEqual({
      title: "No settlements in this period",
      body: "You have no settlements in this period.",
      action: null,
    });
  });

  it("Given no settle-up but a balance not 0, when the screen shows, then the Right now card shows and the Past card shows the same empty words", () => {
    const state = mySettleUpsState({ ...ready, balanceCents: -41650, settleUpCount: 0 });

    const section = past([page([])]);

    expect(state).toBe("ready");
    expect(section.rows).toEqual([]);
    expect(section.empty).toEqual({
      title: "No settlements in this period",
      body: "You have no settlements in this period.",
    });
  });

  it('Given the reads are loading, when the screen shows, then "Loading settlements…" shows', () => {
    const state = mySettleUpsState({
      ...ready,
      isPending: true,
      balanceCents: undefined,
      settleUpCount: undefined,
    });

    const card = mySettleUpsStateCard(state);

    expect(state).toBe("loading");
    expect(card?.title).toBe("Loading settlements…");
  });

  it('Given a read fails (5xx), when the screen shows, then "Settlements couldn\'t load", "No change was confirmed. Try again before continuing." and a "Try again" button that asks again show', () => {
    const state = mySettleUpsState({
      ...ready,
      errorCode: "internal_error",
      balanceCents: -41650,
      settleUpCount: undefined,
    });

    const card = mySettleUpsStateCard(state);

    expect(state).toBe("failed");
    expect(card).toEqual({
      title: "Settlements couldn't load",
      body: "No change was confirmed. Try again before continuing.",
      action: "Try again",
    });
  });

  it('Given the phone is offline, when the screen shows, then "You\'re offline", "This view can\'t verify the latest record while offline. Reconnect before relying on the details or taking action." and "Check connection" show', () => {
    const state = mySettleUpsState({
      ...ready,
      errorCode: "service_unavailable",
      offline: true,
      balanceCents: undefined,
      settleUpCount: undefined,
    });

    const card = mySettleUpsStateCard(state);

    expect(state).toBe("offline");
    expect(card).toEqual({
      title: "You're offline",
      body: "This view can't verify the latest record while offline. Reconnect before relying on the details or taking action.",
      action: "Check connection",
    });
  });

  it("Given long names and big amounts, when shown, then text wraps and amounts are never cut", () => {
    const longName = "Bright Home Locksmith and Security Services of Greater Brooklyn LLC";
    const item = settleUp({ amountCents: 123456789, jobs: 1234 });

    const card = rightNow({ businessName: longName, balances: [balance(DANI, -98765432)] });
    const [row] = past([page([item])], longName).rows;

    expect(card.label).toBe(`You owe ${longName}`);
    expect(card.amount).toBe("$987,654.32");
    expect(row?.title).toBe(`Dec 12 · ${longName} paid you`);
    expect(row?.amount).toBe("$1,234,567.89");
  });
});

describe("My settle-ups permissions", () => {
  it("Given Dani, when the screen asks for settle-ups, then it sends no `techId` (the API answers only Dani's own)", async () => {
    const { asked, call } = fakeCall();

    await askMySettleUps(call, BUSINESS, undefined);

    expect(asked).toEqual([
      { routeId: listSettleUps.id, input: { query: { businessId: BUSINESS } } },
    ]);
    expect(asked.map((a) => a.routeId)).not.toContain(listBalances.id);
  });

  it("Given Dani and another tech Mike with settle-ups, when Dani's screen shows, then none of Mike's settle-ups or balance show", () => {
    const danis = settleUp();
    const mikes = settleUp({ techId: MIKE, techName: "Mike", amountCents: 99900 });

    const card = rightNow({ balances: [balance(MIKE, 99900), balance(DANI, -41650)] });
    const section = past([page([mikes, danis])]);

    expect(card.amount).toBe("$416.50");
    expect(section.rows.map((row) => row.id)).toEqual([danis.id]);
  });

  it("Given a person who is a tech in business A and the owner of business B, when they open My settle-ups, then it shows business A (where they see only their own)", () => {
    // B sorts first, so picking the first business would be wrong.
    const both = businesses({ [OTHER_BUSINESS]: OWNER, [BUSINESS]: TECH });

    const businessId = canOpenMySettleUps(both);

    expect(businessId).toBe(BUSINESS);
  });
});

// Spec: agent-os/specs/2026-12-23-1433-phone-money-v4 (B381)
describe("My settle-ups in Look back (B381)", () => {
  it("Given a tech, then My settle-ups opens the screen it opened before; an owner and a dispatcher have no such row", () => {
    const row = mySettleUpsLookBack(businesses({ [BUSINESS]: TECH }));

    expect(row).toMatchObject({ title: "My settle-ups", href: mySettleUpsRoute() });
    expect(mySettleUpsLookBack(businesses({ [BUSINESS]: OWNER }))).toBeNull();
    expect(mySettleUpsLookBack(businesses({ [BUSINESS]: DISPATCHER }))).toBeNull();
  });
});

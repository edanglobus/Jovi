// Spec: agent-os/specs/2026-12-15-0630-owner-balances (B89: total, rows, states, tech screen, who sees it)
// and 2026-12-23-1433-phone-money-v4 (B381: who owes you first, Settle up rows, order of the page).
// Assumed door of owner-balances.ts for B381:
//   balanceRows(balances, look?), balancesView({ ...query, look? }) with
//     look = { actions, timeZone: string | undefined } (none: no Settle up, no days)
//   a row adds title ("Dani owes $310"), line ("6 jobs since Fri, Dec 18") and
//     settle: { label: "Settle up", spoken: "Settle up with Dani" } | null; "Owes you" goes
//   moneyParts(businesses): the page in order, each { kind: "owner" | "own", businessId, number },
//     { kind: "look_back" } or { kind: "none" } ("No balance of your own to show here yet.")
//   settleDayBusiness(businesses): whose settle-up day to read, or null
//   settleDayLine(businesses, weekday | undefined): the line under the title, or null
import {
  compareBalances,
  type ListedBalance,
  listBalances,
  listLedgerEntries,
  type PermissionKey,
} from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { t } from "../../i18n";
import { balanceBusinesses } from "./balance";
import { askLinesPage } from "./ledger-lines";
import {
  askBalances,
  balanceRows,
  balancesTotal,
  balancesView,
  canCloseWeek,
  moneyParts,
  ownerBalanceBusinesses,
  settleDayBusiness,
  settleDayLine,
  techMoneyTitle,
  techScreenAsk,
} from "./owner-balances";

const dani = "0193b6a0-7c00-7000-8000-0000000000a1";
const mike = "0193b6a0-7c00-7000-8000-0000000000a2";
const carlos = "0193b6a0-7c00-7000-8000-0000000000a3";
const ann = "0193b6a0-7c00-7000-8000-0000000000a4";
const zed = "0193b6a0-7c00-7000-8000-0000000000a5";
const sara = "0193b6a0-7c00-7000-8000-0000000000a6";
const shopA = "0193b6a0-7c00-7000-8000-0000000000b1";
const shopB = "0193b6a0-7c00-7000-8000-0000000000b2";

const owner: PermissionKey[] = ["balance.view_own", "balance.view_all", "settlement.manage"];
const tech: PermissionKey[] = ["job.accept", "job.close", "balance.view_own"];

const NEW_YORK = "America/New_York";
/** Friday, Dec 18 at 22:00 in New York. */
const FRIDAY_NIGHT = "2026-12-19T03:00:00.000Z";
const look = { actions: owner, timeZone: NEW_YORK };

const row = (
  techId: string,
  techName: string | null,
  balanceCents: number,
  more: Partial<ListedBalance> = {},
): ListedBalance => ({ techId, techName, balanceCents, jobs: 1, settledAt: null, ...more });

const week = [row(dani, "Dani", -41650), row(mike, "Mike", -18000), row(carlos, "Carlos", 6300)];

/** Stands in for api.call: keeps what was asked and answers nothing useful. */
function fakeCall() {
  const asked: { routeId: string; input: unknown }[] = [];
  const call = async (route: { id: string }, input: unknown) => {
    asked.push({ routeId: route.id, input });
    return { ok: true as const, value: { balances: [], items: [], nextCursor: null } };
  };
  return { asked, call };
}

describe("balancesTotal", () => {
  it('Given Dani -31000, Mike -10650 and Carlos 6300, then the card reads "Techs owe you", "$416.50" and "You owe Carlos $63.00"', () => {
    const balances = [
      row(dani, "Dani", -31000),
      row(mike, "Mike", -10650),
      row(carlos, "Carlos", 6300),
    ];

    const total = balancesTotal(balances);

    expect(t("money.owner.owedToYou")).toBe("Techs owe you");
    expect(total).toEqual({ owedToYou: "$416.50", youOwe: "You owe Carlos $63.00" });
  });

  it('Given two techs the business owes, when the total is made, then the line reads "You owe 2 techs" with their sum', () => {
    const balances = [row(carlos, "Carlos", 6300), row(ann, "Ann", 5700), row(dani, "Dani", -100)];

    const total = balancesTotal(balances);

    expect(total).toEqual({ owedToYou: "$1.00", youOwe: "You owe 2 techs $120.00" });
  });

  it('Given no tech the business owes, when the total is made, then no "You owe" line shows', () => {
    const balances = [row(dani, "Dani", -41650), row(zed, "Zed", 0)];

    const total = balancesTotal(balances);

    expect(total).toEqual({ owedToYou: "$416.50", youOwe: null });
  });
});

describe("the total card (B381)", () => {
  it('Given two techs the business owes, then the line reads "You owe 2 techs $120.00"; given none, then no line', () => {
    const two = balancesTotal([row(carlos, "Carlos", 6300), row(ann, "Ann", 5700)]);
    const none = balancesTotal([row(dani, "Dani", -31000)]);

    expect(two.youOwe).toBe("You owe 2 techs $120.00");
    expect(none.youOwe).toBeNull();
  });

  it('Given no tech owes, then the card reads "$0.00"', () => {
    const total = balancesTotal([row(carlos, "Carlos", 6300), row(zed, "Zed", 0)]);

    expect(total.owedToYou).toBe("$0.00");
  });
});

describe("balanceRows", () => {
  it("Given balances, then the largest amount comes first, ties go by name, and $0 techs come last", () => {
    const balances = [
      row(mike, "Mike", -18000),
      row(zed, "Zed", 0),
      row(carlos, "Carlos", 6300),
      row(dani, "Dani", -41650),
      row(ann, "Ann", -6300),
    ];

    const rows = balanceRows(balances);

    expect(rows.map((one) => one.name)).toEqual(["Dani", "Mike", "Ann", "Carlos", "Zed"]);
  });

  it('Given Dani, Carlos and Sara, then their rows read "Dani owes $310", "You owe Carlos $63" and "All settled with Sara"', () => {
    const balances = [
      row(sara, "Sara", 0, { jobs: 0, settledAt: FRIDAY_NIGHT }),
      row(carlos, "Carlos", 6300),
      row(dani, "Dani", -31000),
    ];

    const rows = balanceRows(balances, look);

    expect(rows.map((one) => one.title)).toEqual([
      "Dani owes $310",
      "You owe Carlos $63",
      "All settled with Sara",
    ]);
  });

  it('Given 6 jobs and a last settle-up at 2026-12-19T03:00Z in New York, then the line reads "6 jobs since Fri, Dec 18"; given 1 job, "1 job since Fri, Dec 18"', () => {
    const balances = [
      row(dani, "Dani", -31000, { jobs: 6, settledAt: FRIDAY_NIGHT }),
      row(mike, "Mike", -10650, { jobs: 1, settledAt: FRIDAY_NIGHT }),
    ];

    const rows = balanceRows(balances, look);

    expect(rows.map((one) => one.line)).toEqual([
      "6 jobs since Fri, Dec 18",
      "1 job since Fri, Dec 18",
    ]);
  });

  it('Given 6 jobs and no settle-up, then the line reads "6 jobs"', () => {
    const rows = balanceRows([row(dani, "Dani", -31000, { jobs: 6 })], look);

    expect(rows.map((one) => one.line)).toEqual(["6 jobs"]);
  });

  it('Given no open job, then the line reads "Last settled Fri, Dec 18"', () => {
    const rows = balanceRows([row(sara, "Sara", 0, { jobs: 0, settledAt: FRIDAY_NIGHT })], look);

    expect(rows.map((one) => one.line)).toEqual(["Last settled Fri, Dec 18"]);
  });

  it('Given the business time zone is not read, then no day shows: 6 jobs and a last settle-up read "6 jobs", and no open job has no line', () => {
    const balances = [
      row(dani, "Dani", -31000, { jobs: 6, settledAt: FRIDAY_NIGHT }),
      row(sara, "Sara", 0, { jobs: 0, settledAt: FRIDAY_NIGHT }),
    ];

    const rows = balanceRows(balances, { ...look, timeZone: undefined });

    expect(rows.map((one) => one.line)).toEqual(["6 jobs", null]);
  });

  it("Given a zero balance, then it has no Settle up button", () => {
    const balances = [row(dani, "Dani", -31000), row(sara, "Sara", 0, { jobs: 2 })];

    const rows = balanceRows(balances, look);

    expect(rows.map((one) => [one.name, one.settle !== null])).toEqual([
      ["Dani", true],
      ["Sara", false],
    ]);
  });

  it("Given an owner who does jobs, then their own row shows only while money is open: nobody settles with themselves", () => {
    const own = (cents: number) => balanceRows([row(zed, "Olivia", cents)], { ...look, me: zed });

    expect(own(0)).toEqual([]);
    expect(own(-500).map((one) => one.title)).toEqual(["Olivia owes $5"]);
  });

  it('Given a balance not 0 and `settlement.manage`, then the row\'s button is read aloud as "Settle up with Dani"', () => {
    const rows = balanceRows([row(dani, "Dani", -31000)], look);

    expect(rows.map((one) => one.settle)).toEqual([
      { label: "Settle up", spoken: "Settle up with Dani" },
    ]);
  });

  it("Given no `settlement.manage`, then no row has Settle up", () => {
    const viewer: PermissionKey[] = ["balance.view_own", "balance.view_all"];

    const rows = balanceRows(week, { ...look, actions: viewer });

    expect(rows.map((one) => one.settle)).toEqual([null, null, null]);
  });

  it('Given a row with no name, then it reads "Removed person owes $5" and still has Settle up', () => {
    const rows = balanceRows([row(zed, null, -500)], look);

    expect(rows.map((one) => one.title)).toEqual(["Removed person owes $5"]);
    expect(rows.map((one) => one.settle?.label)).toEqual(["Settle up"]);
  });

  it('Given a row with no name, then it reads "Removed person"', () => {
    const balances = [row(zed, null, -500)];

    const rows = balanceRows(balances);

    expect(rows.map((one) => one.name)).toEqual(["Removed person"]);
  });
});

// Spec: agent-os/specs/2026-12-27-2200-money-pages
describe("first names beside an amount", () => {
  it("Given full names, then a row has the first name, the avatar and Settle up the whole one", () => {
    const [one] = balanceRows([row(dani, "Dani Levi", -83475)], look);

    expect(one).toMatchObject({ name: "Dani Levi", title: "Dani owes $834.75" });
    expect(one?.settle?.spoken).toBe("Settle up with Dani Levi");
  });

  it("Given two techs with one first name, then the last name's letter tells them apart", () => {
    const rows = balanceRows([row(dani, "Dani Levi", -31000), row(mike, "Dani Cohen", 6300)], look);

    expect(rows.map((one) => one.title)).toEqual(["Dani L. owes $310", "You owe Dani C. $63"]);
  });
});

describe("balancesView", () => {
  it("Given no tech with entries, then the words of the empty card show; given only $0 techs, then their rows show", () => {
    const query = { isPending: false, errorCode: null, look };

    const none = balancesView({ ...query, balances: [] });
    const even = balancesView({ ...query, balances: [row(zed, "Zed", 0)] });

    expect([none.state, none.message]).toEqual(["empty", "Each tech's balance shows here"]);
    expect([even.state, even.message]).toEqual(["ready", null]);
    expect(even.rows.map((one) => one.name)).toEqual(["Zed"]);
  });

  it("Given a loaded list, then the view's rows have the same words and Settle up as `balanceRows`", () => {
    const balances = [row(dani, "Dani", -31000, { jobs: 6, settledAt: FRIDAY_NIGHT })];

    const view = balancesView({ balances, isPending: false, errorCode: null, look });

    expect(view.rows.map((one) => [one.title, one.line, one.settle?.spoken])).toEqual([
      ["Dani owes $310", "6 jobs since Fri, Dec 18", "Settle up with Dani"],
    ]);
  });

  it("Given loading, offline or a failed read with no list yet, then the screen shows that state; a failed reload keeps the last list", () => {
    const loading = { balances: undefined, isPending: true, errorCode: null };
    const offline = { balances: undefined, isPending: false, errorCode: "service_unavailable" };
    const failed = { balances: undefined, isPending: false, errorCode: "internal_error" };
    const failedReload = { balances: week, isPending: false, errorCode: "internal_error" };

    const states = [loading, offline, failed].map((query) => balancesView(query).state);
    const kept = balancesView(failedReload);

    expect(states).toEqual(["loading", "offline", "failed"]);
    expect(kept.state).toBe("ready");
    expect(kept.rows.map((one) => one.techId)).toEqual([dani, mike, carlos]);
  });
});

describe("techScreenAsk", () => {
  it("Given the owner taps a tech, when the tech screen opens, then it asks that tech's balance and lines in that business", async () => {
    const { asked, call } = fakeCall();

    const ask = techScreenAsk(owner, shopA, dani);
    if (ask === null) throw new Error("the owner must get an ask");
    await askBalances(call, ask.businessId);
    await askLinesPage(call, { ...ask, cursor: undefined });

    expect(ask).toEqual({ businessId: shopA, techId: dani });
    expect(asked).toEqual([
      { routeId: listBalances.id, input: { query: { businessId: shopA } } },
      {
        routeId: listLedgerEntries.id,
        input: { query: { businessId: shopA, techId: dani, limit: 20 } },
      },
    ]);
  });
});

describe("who sees the owner's Balances", () => {
  it("Given a person with `balance.view_all` in a business, when the Money tab shows, then they get the by-tech Balances for it and no own-balance card", () => {
    const businesses = { [shopA]: owner };

    const balances = ownerBalanceBusinesses(businesses);
    const cards = balanceBusinesses(businesses);

    expect(balances).toEqual([shopA]);
    expect(cards).toEqual([]);
  });

  it("Given a tech (`balance.view_own` only), when the Money tab shows, then they get their own card only (B19 unchanged)", () => {
    const businesses = { [shopA]: tech };

    const balances = ownerBalanceBusinesses(businesses);
    const cards = balanceBusinesses(businesses);

    expect(balances).toEqual([]);
    expect(cards).toEqual([shopA]);
  });

  it("Given a person without `settlement.manage`, when a tech screen shows, then there is no Close week button; a tech at $0 has none either", () => {
    const viewer: PermissionKey[] = ["balance.view_own", "balance.view_all"];

    const withoutManage = canCloseWeek(viewer, -41650);
    const atZero = canCloseWeek(owner, 0);
    const ownerWithBalance = [canCloseWeek(owner, -41650), canCloseWeek(owner, 6300)];

    expect(withoutManage).toBe(false);
    expect(atZero).toBe(false);
    expect(ownerWithBalance).toEqual([true, true]);
  });

  it("Given an owner of two businesses, when the Money tab shows, then each business has its own Balances and every call names that business", async () => {
    const businesses = { [shopB]: owner, [shopA]: owner };
    const { asked, call } = fakeCall();

    const ids = ownerBalanceBusinesses(businesses);
    for (const id of ids) await askBalances(call, id);

    expect(ids).toEqual([shopA, shopB]);
    expect(asked.map((one) => one.input)).toEqual([
      { query: { businessId: shopA } },
      { query: { businessId: shopB } },
    ]);
  });
});

describe("owner balances use the shared logic (B102)", () => {
  it("Given balances, when the phone sorts its rows, then they keep the order of `compareBalances` from @jovi/shared", () => {
    const balances = [...week, row(ann, "Ann", 6300), row(zed, null, 0)];

    const rows = balanceRows(balances);

    const shared = balances.sort(compareBalances).map((one) => one.techId);
    expect(rows.map((one) => one.techId)).toEqual(shared);
    expect(typeof compareBalances).toBe("function");
  });
});

describe("the Money page's order (B381)", () => {
  it("Given balances, then the total and one row per tech with Settle up come before This month and History", () => {
    const parts = moneyParts({ [shopA]: owner });

    expect(parts).toEqual([
      { kind: "owner", businessId: shopA, number: null },
      { kind: "look_back" },
    ]);
  });

  it("Given a tech, then their own part comes first and Look back last", () => {
    const parts = moneyParts({ [shopA]: tech });

    expect(parts).toEqual([
      { kind: "own", businessId: shopA, number: null },
      { kind: "look_back" },
    ]);
  });

  it("Given a tech, then Money shows no total card, no Settle up card, no other tech and no settle-up day", () => {
    const businesses = { [shopA]: tech };

    const parts = moneyParts(businesses);

    // The total card and the Settle up card are the "owner" part.
    expect(parts.filter((part) => part.kind === "owner")).toEqual([]);
    expect(settleDayBusiness(businesses)).toBeNull();
    expect(settleDayLine(businesses, 5)).toBeNull();
  });

  it("Given a person who owns one business and works in another, then the owner parts, the own part of the other business, and Look back once", () => {
    // The own business sorts last, so sorting alone would be wrong.
    const parts = moneyParts({ [shopA]: tech, [shopB]: owner });

    expect(parts).toEqual([
      { kind: "owner", businessId: shopB, number: null },
      { kind: "own", businessId: shopA, number: null },
      { kind: "look_back" },
    ]);
  });

  it("Given two owner businesses, then each has its own numbered block and Look back comes once", () => {
    const parts = moneyParts({ [shopB]: owner, [shopA]: owner });

    expect(parts).toEqual([
      { kind: "owner", businessId: shopA, number: 1 },
      { kind: "owner", businessId: shopB, number: 2 },
      { kind: "look_back" },
    ]);
  });

  it('Given a person with no balance in any business, then "No balance of your own to show here yet." shows as before', () => {
    const parts = moneyParts({ [shopA]: ["job.accept"] });

    expect(parts).toEqual([{ kind: "look_back" }, { kind: "none" }]);
    expect(t("money.none")).toBe("No balance of your own to show here yet.");
  });
});

describe("the settle-up day under the title (B381)", () => {
  const manager: PermissionKey[] = [...owner, "business.manage"];

  it('Given one owner business and settle-up weekday 5, then the line under the title reads "Settle-up day is Friday"', () => {
    const businesses = { [shopA]: tech, [shopB]: manager };

    expect(settleDayBusiness(businesses)).toBe(shopB);
    expect(settleDayLine(businesses, 5)).toBe("Settle-up day is Friday");
  });

  it("Given two owner businesses, no `business.manage`, or the day not read, then there is no line under the title", () => {
    const two = { [shopA]: manager, [shopB]: manager };
    // Two owner businesses, only one of them managed: still two.
    const mixed = { [shopA]: owner, [shopB]: manager };
    const unmanaged = { [shopA]: owner };

    const lines = [two, mixed, unmanaged].map((businesses) => settleDayLine(businesses, 5));
    const notRead = settleDayLine({ [shopA]: manager }, undefined);

    expect(lines).toEqual([null, null, null]);
    expect([two, mixed, unmanaged].map(settleDayBusiness)).toEqual([null, null, null]);
    expect(notRead).toBeNull();
  });
});

describe("the balance on a tech's own page (B914)", () => {
  it("Given balances, then it says who owes whom and how much; a tech with no money yet is settled", () => {
    const say = (techId: string, techName: string) => techMoneyTitle(week, { techId, techName });
    expect(say(dani, "Dani Reyes")).toBe("Dani owes $416.50");
    expect(say(carlos, "Carlos Diaz")).toBe("You owe Carlos $63");
    expect(say(sara, "Sara Bell")).toBe("All settled with Sara");
  });
});

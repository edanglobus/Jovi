// Spec: agent-os/specs/2026-12-15-0630-owner-balances (B89: total, rows, states, tech screen, who sees it)
import {
  type Balance,
  compareBalances,
  listBalances,
  listLedgerEntries,
  type PermissionKey,
} from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { balanceBusinesses } from "./balance";
import { askLinesPage } from "./ledger-lines";
import {
  askBalances,
  balanceRows,
  balancesTotal,
  balancesView,
  canCloseWeek,
  ownerBalanceBusinesses,
  techScreenAsk,
} from "./owner-balances";

const dani = "0193b6a0-7c00-7000-8000-0000000000a1";
const mike = "0193b6a0-7c00-7000-8000-0000000000a2";
const carlos = "0193b6a0-7c00-7000-8000-0000000000a3";
const ann = "0193b6a0-7c00-7000-8000-0000000000a4";
const zed = "0193b6a0-7c00-7000-8000-0000000000a5";
const shopA = "0193b6a0-7c00-7000-8000-0000000000b1";
const shopB = "0193b6a0-7c00-7000-8000-0000000000b2";

const owner: PermissionKey[] = ["balance.view_own", "balance.view_all", "settlement.manage"];
const tech: PermissionKey[] = ["job.accept", "job.close", "balance.view_own"];

const row = (techId: string, techName: string | null, balanceCents: number): Balance => ({
  techId,
  techName,
  balanceCents,
});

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
  it('Given Dani -41650 and Mike -18000 and Carlos 6300, when the total is made, then "Owed to you" is $596.50 and the line reads "You owe Carlos $63.00"', () => {
    const balances = week;

    const total = balancesTotal(balances);

    expect(total).toEqual({ owedToYou: "$596.50", youOwe: "You owe Carlos $63.00" });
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

describe("balanceRows", () => {
  it("Given balances, when the rows are made, then techs at 0 are left out, the largest amount comes first and ties go by name", () => {
    const balances = [
      row(mike, "Mike", -18000),
      row(zed, "Zed", 0),
      row(carlos, "Carlos", 6300),
      row(dani, "Dani", -41650),
      row(ann, "Ann", -6300),
    ];

    const rows = balanceRows(balances);

    expect(rows.map((one) => one.name)).toEqual(["Dani", "Mike", "Ann", "Carlos"]);
  });

  it('Given a row below 0, then it reads "Owes you" with the amount shown positive; above 0, "You owe them"', () => {
    const balances = [row(dani, "Dani", -41650), row(carlos, "Carlos", 6300)];

    const rows = balanceRows(balances);

    expect(rows.map(({ techId, amount, label }) => ({ techId, amount, label }))).toEqual([
      { techId: dani, amount: "$416.50", label: "Owes you" },
      { techId: carlos, amount: "$63.00", label: "You owe them" },
    ]);
  });

  it('Given a row with no name, then it reads "Removed person"', () => {
    const balances = [row(zed, null, -500)];

    const rows = balanceRows(balances);

    expect(rows.map((one) => one.name)).toEqual(["Removed person"]);
  });
});

describe("balancesView", () => {
  it('Given no row with a balance, when the screen shows, then it reads "No balances to settle"', () => {
    const query = { balances: [row(zed, "Zed", 0)], isPending: false, errorCode: null };

    const view = balancesView(query);

    expect(view.state).toBe("empty");
    expect(view.message).toBe("No balances to settle");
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

    const shared = balances
      .filter((one) => one.balanceCents !== 0)
      .sort(compareBalances)
      .map((one) => one.techId);
    expect(rows.map((one) => one.techId)).toEqual(shared);
    expect(typeof compareBalances).toBe("function");
  });
});

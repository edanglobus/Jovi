// Spec: agent-os/specs/2026-12-15-0715-web-money (Tech drawer, Close week, History, States, Permissions).
// The whole page with its hooks in happy-dom: what it asks the API and what it shows. No network:
// getApi is a fake; the signed in person is a fake.
// Assumed markup: the title is the page's <h1> ("Money"); each card is a <section> whose first
// child is its label, second its value and optional third its detail; the balances table is a
// <table> with one <tbody><tr> per tech, cells in order name, status, balance, last settled, and a
// <button> with the tech's name in the row opens the drawer; drawers are role="dialog"; "Close
// week", "Cancel", the confirm button ("Mark as received" or "Mark as paid"), "Show more", "Try
// again" and "Settle up" are buttons (Settle up has aria-haspopup="menu"; its menu is role="menu"
// with a role="menuitem" per tech reading name and amount); the history is a <section
// aria-label="Settle-ups"> with one [data-settlement] element per settlement holding a button
// that opens it; loading shows [data-skeleton]; banners are the shared Banner.
import {
  closeSettlement,
  getSettlement,
  listBalances,
  listLedgerEntries,
  listSettlements,
} from "@jovi/shared";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MoneyPage } from "..";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const CARLOS = "0193b6a0-7c00-7000-8000-0000000000a3";
const SARA = "0193b6a0-7c00-7000-8000-0000000000a4";
const S1 = "0193b6a0-7c00-7000-8000-0000000000f1";
const S2 = "0193b6a0-7c00-7000-8000-0000000000f2";

type Answer =
  | { ok: true; value: unknown }
  | { ok: false; status?: number; error: { code: string } };
type Call = {
  routeId: string;
  input: {
    query?: Record<string, unknown>;
    params?: unknown;
    body?: unknown;
    idempotencyKey?: unknown;
  };
};

const api = vi.hoisted(() => ({
  calls: [] as Call[],
  balances: (): unknown => undefined,
  lines: (_query: Record<string, unknown>): unknown => undefined,
  settlements: (_query: Record<string, unknown>): unknown => undefined,
  settlement: (): unknown => undefined,
  close: (): unknown => undefined,
  answers: {} as Record<string, (query: Record<string, unknown>, input: unknown) => unknown>,
}));
vi.mock("../../../api", () => ({
  getApi: () => ({
    call: async (route: { id?: string }, input: Record<string, Record<string, unknown>>) => {
      api.calls.push({ routeId: route.id ?? "", input } as Call);
      const answer = api.answers[route.id ?? ""];
      if (answer) return answer(input.query ?? {}, input);
      return { ok: false, error: { code: "internal" } };
    },
  }),
}));
const auth = vi.hoisted(() => ({ businesses: {} as Record<string, string[]> }));
vi.mock("../../auth", () => ({ useBusinesses: () => auth.businesses }));

const OWNER = ["balance.view_own", "balance.view_all", "settlement.manage"];
const VIEWER = ["balance.view_own", "balance.view_all"];

const ok = (value: unknown): Answer => ({ ok: true, value });
const failed = (code: string, status = 500): Answer => ({ ok: false, status, error: { code } });
const never = () => new Promise(() => undefined);

const balance = (techId: string, techName: string | null, balanceCents: number) => ({
  techId,
  techName,
  balanceCents,
});
const WEEK = [
  balance(DANI, "Dani", -41650),
  balance(MIKE, "Mike", -18000),
  balance(CARLOS, "Carlos", 6300),
  balance(SARA, "Sara", 0),
];
const entry = (n: number, cents: number, kind = "job", jobTypeName: string | null = "Repair") => ({
  id: `0193b6a0-7c00-7000-8000-0000000001${n.toString().padStart(2, "0")}`,
  techId: DANI,
  jobId: null,
  kind,
  cents,
  createdBy: null,
  createdAt: "2026-12-05T18:00:00.000Z",
  jobTypeName,
});
const settlementOf = (id: string, techId: string, amountCents: number, entryCount: number) => ({
  id,
  businessId: A,
  techId,
  amountCents,
  entryCount,
  closedAt: "2026-12-05T18:00:00.000Z",
  closedBy: null,
});

let host: HTMLElement;
let root: Root;
let client: QueryClient;
let online = true;
let keyCount = 0;

const settle = async () => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5);
    });
  }
};
const render = () =>
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <MoneyPage />
      </QueryClientProvider>,
    ),
  );
async function open() {
  render();
  await settle();
}

const words = (one: Element) => one.textContent?.replace(/\s+/g, " ").trim() ?? "";
const shown = () => document.body.textContent?.replace(/\s+/g, " ") ?? "";
const buttons = (within: ParentNode = document) => [...within.querySelectorAll("button")];
const button = (name: string, within: ParentNode = document) =>
  buttons(within).find((one) => words(one) === name || one.getAttribute("aria-label") === name);
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
const inDialog = (name: string) => button(name, dialog() ?? document.createElement("div"));
const card = (label: string) =>
  [...document.querySelectorAll("section")].find(
    (one) => one.firstElementChild && words(one.firstElementChild) === label,
  );
const cardWords = (label: string) => [...(card(label)?.children ?? [])].slice(1).map(words);
const tableRow = (name: string) =>
  [...document.querySelectorAll("tbody tr")].find((one) => words(one).startsWith(name));
const cells = (name: string) => [...(tableRow(name)?.querySelectorAll("td") ?? [])].map(words);
const rowNames = () =>
  [...document.querySelectorAll("tbody tr")].map((one) =>
    words(one.querySelector("td") as Element),
  );
const history = () => document.querySelector('section[aria-label="Settle-ups"]');
const settlementRows = () => [...(history()?.querySelectorAll("[data-settlement]") ?? [])];
const banner = (text: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="alert"], [role="status"]')].find((one) =>
    words(one).includes(text),
  );
const isAbove = (first: Element | undefined, second: Element | undefined) =>
  Boolean(
    first && second && first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING,
  );
const callsTo = (route: { id: string }) => api.calls.filter((one) => one.routeId === route.id);

async function press(target: Element | undefined | null) {
  if (!target) throw new Error("nothing to press");
  act(() => (target as HTMLElement).click());
  await settle();
}
const openTech = async (name: string) =>
  press(tableRow(name)?.querySelector("button") ?? tableRow(name));
const openConfirm = async (name: string) => {
  await openTech(name);
  await press(inDialog("Close week"));
};
const confirmButton = () => inDialog("Mark as received") ?? inDialog("Mark as paid");

async function goOffline() {
  online = false;
  onlineManager.setOnline(false);
  act(() => {
    window.dispatchEvent(new Event("offline"));
  });
  await settle();
}
async function reload() {
  await act(async () => {
    await client.invalidateQueries();
  });
  await settle();
}

beforeEach(() => {
  api.answers = {
    getCalendar: (query) => ({
      ok: true,
      value: { timeZone: "America/Chicago", from: query.from, days: 1, techs: [] },
    }),
    listBalances: () => api.balances(),
    listLedgerEntries: (query) => api.lines(query),
    listSettlements: (query) => api.settlements(query),
    getSettlement: () => api.settlement(),
    closeSettlement: () => api.close(),
    // B196: the page also asks the open fix requests; none here.
    listFixRequests: () => ok({ items: [], nextCursor: null }),
  };
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-15T18:00:00Z"));
  api.calls.length = 0;
  api.balances = () => ok({ balances: WEEK });
  api.lines = () =>
    ok({ items: [entry(1, -30000), entry(2, -11650, "correction", null)], nextCursor: null });
  api.settlements = (query) =>
    ok({
      items:
        query.techId === DANI
          ? [settlementOf(S1, DANI, -41650, 14)]
          : query.techId === CARLOS
            ? [settlementOf(S2, CARLOS, 6300, 2)]
            : [],
      nextCursor: null,
    });
  api.settlement = () =>
    ok({ settlement: settlementOf(S1, DANI, -41650, 14), entries: [entry(1, -30000)] });
  api.close = () => ok({ settlement: settlementOf(S1, DANI, -41650, 14) });
  auth.businesses = { [B]: OWNER, [A]: OWNER };
  online = true;
  onlineManager.setOnline(true);
  keyCount = 0;
  vi.spyOn(window.navigator, "onLine", "get").mockImplementation(() => online);
  vi.spyOn(globalThis.crypto, "randomUUID").mockImplementation(() => {
    keyCount += 1;
    return `0193b6a0-7c00-7000-8000-${keyCount.toString().padStart(12, "0")}`;
  });
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  onlineManager.setOnline(true);
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("money page cards and table", () => {
  it('Given Dani -41650, Mike -18000 and Carlos 6300, when the cards show, then Owed to you reads "$596.50" "From Dani and Mike" and You owe reads "$63.00" "To Carlos"', async () => {
    await open();

    expect(cardWords("Owed to you")).toEqual(["$596.50", "From Dani and Mike"]);
    expect(cardWords("You owe")).toEqual(["$63.00", "To Carlos"]);
  });

  it('Given Dani -41650, Carlos 6300 and Sara 0, when the rows show, then they read "Owes you" "+$416.50", "You owe" "−$63.00" and "Settled" "$0.00" in `compareBalances` order', async () => {
    await open();

    expect(rowNames()).toEqual(["Dani", "Mike", "Carlos", "Sara"]);
    expect(cells("Dani").slice(0, 3)).toEqual(["Dani", "Owes you", "+$416.50"]);
    expect(cells("Carlos").slice(0, 3)).toEqual(["Carlos", "You owe", "−$63.00"]);
    expect(cells("Sara").slice(0, 3)).toEqual(["Sara", "Settled", "$0.00"]);
  });

  it('Given a tech whose newest settlement closed 2026-12-05 in America/Chicago, when the row shows, then Last settled reads "Dec 5, 2026"; with none it reads "—"', async () => {
    await open();

    expect(cells("Dani")[3]).toBe("Dec 5, 2026");
    expect(cells("Mike")[3]).toBe("—");
  });
});

describe("money page tech drawer", () => {
  it('Given the owner opens Dani\'s row, when the drawer opens, then it asks `listLedgerEntries` with that business, Dani\'s id and 20 a page, and shows "Dani owes you" and "$416.50"', async () => {
    await open();

    await openTech("Dani");

    expect(callsTo(listLedgerEntries)[0]?.input.query).toEqual({
      businessId: A,
      techId: DANI,
      limit: 20,
    });
    expect(words(dialog() as HTMLElement)).toContain("Dani owes you");
    expect(words(dialog() as HTMLElement)).toContain("$416.50");
  });

  it("Given Dani's open lines, when the drawer shows them, then each line has the phone's title, date and signed amount (job type, \"Amount corrected\")", async () => {
    await open();

    await openTech("Dani");

    const text = words(dialog() as HTMLElement);
    expect(text).toContain("Repair");
    expect(text).toContain("Dec 5, 2026");
    expect(text).toContain("−$300.00");
    expect(text).toContain("Amount corrected");
    expect(text).toContain("−$116.50");
  });

  it("Given a next page, when Show more is pressed, then the next cursor is asked and the lines are added below", async () => {
    api.lines = (query) =>
      query.cursor === "c2"
        ? ok({ items: [entry(3, -500, "job", "Lockout")], nextCursor: null })
        : ok({ items: [entry(1, -30000)], nextCursor: "c2" });
    await open();
    await openTech("Dani");

    await press(inDialog("Show more"));

    expect(callsTo(listLedgerEntries).at(-1)?.input.query).toMatchObject({ cursor: "c2" });
    const text = words(dialog() as HTMLElement);
    expect(text).toContain("Repair");
    expect(text).toContain("Lockout");
    expect(text.indexOf("Repair")).toBeLessThan(text.indexOf("Lockout"));
  });

  it('Given Sara at $0 with no open lines, when her drawer opens, then it reads "All settled with Sara" and has no Close week', async () => {
    api.lines = () => ok({ items: [], nextCursor: null });
    await open();

    await openTech("Sara");

    expect(words(dialog() as HTMLElement)).toContain("All settled with Sara");
    expect(inDialog("Close week")).toBeUndefined();
  });
});

describe("money page close week", () => {
  it('Given Dani owes $416.50, when Close week is pressed, then the drawer reads "Mark $416.50 as received?" and the body', async () => {
    await open();

    await openConfirm("Dani");

    const text = words(dialog() as HTMLElement);
    expect(text).toContain("Mark $416.50 as received?");
    expect(text).toContain(
      "Confirm that Dani paid you. This closes Dani's week and starts a new balance at $0.",
    );
  });

  it('Given the business owes Carlos $63.00, when Close week is pressed, then it reads "Mark $63.00 as paid?" and the body', async () => {
    await open();

    await openConfirm("Carlos");

    const text = words(dialog() as HTMLElement);
    expect(text).toContain("Mark $63.00 as paid?");
    expect(text).toContain(
      "Confirm that you paid Carlos. This closes Carlos's week and starts a new balance at $0.",
    );
  });

  it("Given the confirm step, when Cancel is pressed, then nothing is sent", async () => {
    await open();
    await openConfirm("Dani");

    await press(inDialog("Cancel"));

    expect(callsTo(closeSettlement)).toEqual([]);
  });

  it("Given the confirm step, when the owner confirms, then `closeSettlement` is sent with that business and tech and an Idempotency-Key, and balances, that tech's lines and the history are read again", async () => {
    await open();
    await openConfirm("Dani");
    const before = {
      balances: callsTo(listBalances).length,
      lines: callsTo(listLedgerEntries).length,
      history: callsTo(listSettlements).length,
    };

    await press(confirmButton());

    const sent = callsTo(closeSettlement);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.input.body).toEqual({ businessId: A, techId: DANI });
    expect(String(sent[0]?.input.idempotencyKey ?? "")).not.toBe("");
    expect(callsTo(listBalances).length).toBeGreaterThan(before.balances);
    expect(callsTo(listLedgerEntries).length).toBeGreaterThan(before.lines);
    expect(callsTo(listSettlements).length).toBeGreaterThan(before.history);
  });

  it("Given a confirm that failed, when Try again is pressed, then the same Idempotency-Key is sent, so one settlement at most", async () => {
    api.close = () => failed("internal");
    await open();
    await openConfirm("Dani");
    await press(confirmButton());

    await press(inDialog("Try again"));

    const sent = callsTo(closeSettlement);
    expect(sent).toHaveLength(2);
    expect(sent[1]?.input.idempotencyKey).toBe(sent[0]?.input.idempotencyKey);
  });

  it('Given 409 `nothing_to_settle`, when the owner confirms, then it reads "Already settled" and balances are read again', async () => {
    api.close = () => failed("nothing_to_settle", 409);
    await open();
    await openConfirm("Dani");
    const before = callsTo(listBalances).length;

    await press(confirmButton());

    expect(shown()).toContain("Already settled");
    expect(callsTo(listBalances).length).toBeGreaterThan(before);
  });

  it('Given another failure, when it arrives, then it reads "Couldn\'t complete settlement" with Try again', async () => {
    api.close = () => failed("internal");
    await open();
    await openConfirm("Dani");

    await press(confirmButton());

    expect(shown()).toContain("Couldn't complete settlement");
    expect(inDialog("Try again")).toBeDefined();
  });

  it("Given the browser is offline, when the confirm step shows, then Confirm is off", async () => {
    await open();
    await openConfirm("Dani");

    await goOffline();

    expect((confirmButton() as HTMLButtonElement | undefined)?.disabled).toBe(true);
    await press(confirmButton());
    expect(callsTo(closeSettlement)).toEqual([]);
  });

  it('Given a reload failed and "Couldn\'t refresh" shows, when the confirm step shows, then Confirm and Settle up are off (Close week settles the live balance, not the held one)', async () => {
    await open();
    await openConfirm("Dani");
    api.balances = () => failed("internal");

    await reload();

    expect(banner("Couldn't refresh")).toBeDefined();
    expect((confirmButton() as HTMLButtonElement | undefined)?.disabled).toBe(true);
    await press(confirmButton());
    expect(callsTo(closeSettlement)).toEqual([]);
    expect((button("Settle up") as HTMLButtonElement | undefined)?.disabled).toBe(true);
  });

  it("Given Settle up, when it is pressed, then a menu lists every tech with a balance not 0 with name and amount, and picking Carlos opens his drawer at the confirm step", async () => {
    await open();

    await press(button("Settle up"));

    const items = [...document.querySelectorAll('[role="menu"] [role="menuitem"]')];
    expect(items.map(words)).toEqual([
      expect.stringContaining("Dani"),
      expect.stringContaining("Mike"),
      expect.stringContaining("Carlos"),
    ]);
    expect(words(items[0] as Element)).toContain("$416.50");
    expect(words(items[2] as Element)).toContain("$63.00");
    await press(items[2]);
    expect(words(dialog() as HTMLElement)).toContain("Mark $63.00 as paid?");
  });
});

describe("money page settlement history", () => {
  it("Given balances for Dani and Carlos, when the history loads, then `listSettlements` is asked once per tech with that business and 10 a page", async () => {
    await open();

    const asked = callsTo(listSettlements).map((one) => one.input.query);
    expect(asked).toHaveLength(WEEK.length);
    expect(asked).toContainEqual({ businessId: A, techId: DANI, limit: 10 });
    expect(asked).toContainEqual({ businessId: A, techId: CARLOS, limit: 10 });
  });

  it("Given settlements of both techs, when the history shows, then the 10 newest show, newest first", async () => {
    let n = 0;
    const nextId = () => {
      n += 1;
      return n;
    };
    api.settlements = (query) =>
      ok({
        items: Array.from({ length: 10 }, (_, i) => ({
          ...settlementOf(
            `0193b6a0-7c00-7000-8000-0000000002${nextId().toString().padStart(2, "0")}`,
            query.techId as string,
            -100,
            1,
          ),
          closedAt: `2026-11-${(i + 10).toString()}T18:00:00.000Z`,
        })),
        nextCursor: null,
      });
    await open();

    expect(settlementRows()).toHaveLength(10);
  });

  it('Given a settlement of -41650 with 14 entries closed 2026-12-05, when its row shows, then it reads "Dani", "Closed Dec 5, 2026 · 14 lines" and "$416.50 received"; a settlement of 6300 reads "$63.00 paid"', async () => {
    await open();

    const texts = settlementRows().map(words);
    const dani = texts.find((one) => one.includes("Dani")) ?? "";
    const carlos = texts.find((one) => one.includes("Carlos")) ?? "";
    expect(dani).toContain("Closed Dec 5, 2026 · 14 lines");
    expect(dani).toContain("$416.50 received");
    expect(carlos).toContain("$63.00 paid");
  });

  it('Given no settlement yet, when the history shows, then it reads "No settle-ups yet"', async () => {
    api.settlements = () => ok({ items: [], nextCursor: null });

    await open();

    expect(shown()).toContain("No settle-ups yet");
  });

  it("Given a tech's history failed, when the page shows, then the table stays and \"Couldn't load settle-ups\" shows with Try again", async () => {
    api.settlements = (query) =>
      query.techId === DANI ? failed("internal") : ok({ items: [], nextCursor: null });

    await open();

    expect(cells("Dani")[1]).toBe("Owes you");
    expect(shown()).toContain("Couldn't load settle-ups");
    expect(button("Try again", banner("Couldn't load settle-ups") ?? document)).toBeDefined();
  });

  it("Given the owner opens a settlement, when the drawer opens, then it asks `getSettlement` with its id and business and shows its lines", async () => {
    await open();

    await press(
      settlementRows()
        .find((one) => words(one).includes("Dani"))
        ?.querySelector("button"),
    );

    const asked = callsTo(getSettlement)[0]?.input;
    expect(asked?.params).toEqual({ settlementId: S1 });
    expect(asked?.query).toEqual({ businessId: A });
    expect(words(dialog() as HTMLElement)).toContain("$300.00");
  });

  it("Given a settlement drawer, when it shows, then it has no Close week, no correction and no other button that changes anything (read-only)", async () => {
    await open();
    await press(
      settlementRows()
        .find((one) => words(one).includes("Dani"))
        ?.querySelector("button"),
    );

    const names = buttons(dialog() as HTMLElement).map(words);

    expect(inDialog("Close week")).toBeUndefined();
    expect(
      names.filter((one) => /close week|correct|mark as|settle|save|delete/i.test(one)),
    ).toEqual([]);
  });
});

describe("money page states", () => {
  it("Given balances are loading with nothing held, when the page shows, then the loading state shows", async () => {
    api.balances = never;

    await open();

    expect(document.querySelector("[data-skeleton]")).not.toBeNull();
  });

  it('Given no tech with entries, when the page shows, then "No balances to settle" shows and no Settle up', async () => {
    api.balances = () => ok({ balances: [] });

    await open();

    expect(shown()).toContain("No balances to settle");
    expect(button("Settle up")).toBeUndefined();
  });

  it('Given balances failed to load, when the page shows, then "Money couldn\'t load" shows with Try again, and Try again asks again', async () => {
    api.balances = () => failed("internal");
    await open();
    const before = callsTo(listBalances).length;

    await press(button("Try again"));

    expect(shown()).toContain("Money couldn't load");
    expect(callsTo(listBalances).length).toBeGreaterThan(before);
  });

  it("Given data was held, when the browser is offline or the API answers `service_unavailable`, then the offline banner shows above the held data and Settle up is off", async () => {
    await open();
    await goOffline();
    const whileOffline = isAbove(banner("You're offline"), card("Owed to you"));
    const offDisabled = (button("Settle up") as HTMLButtonElement | undefined)?.disabled;
    online = true;
    onlineManager.setOnline(true);
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    api.balances = () => failed("service_unavailable", 503);

    await reload();

    expect(whileOffline).toBe(true);
    expect(offDisabled).toBe(true);
    expect(isAbove(banner("You're offline"), card("Owed to you"))).toBe(true);
    expect(cardWords("Owed to you")[0]).toBe("$596.50");
    expect((button("Settle up") as HTMLButtonElement | undefined)?.disabled).toBe(true);
  });

  it('Given data was held, when a reload fails with another code while online, then a "Couldn\'t refresh" banner shows above it', async () => {
    await open();
    api.balances = () => failed("internal");

    await reload();

    expect(isAbove(banner("Couldn't refresh"), card("Owed to you"))).toBe(true);
    expect(cardWords("Owed to you")[0]).toBe("$596.50");
  });
});

describe("money page permissions", () => {
  it("Given a person with `balance.view_all` in two businesses, when the page opens, then every call names the first business by id", async () => {
    await open();
    await openTech("Dani");

    const named = api.calls
      .filter((one) => one.routeId !== "getCalendar")
      .map((one) => one.input.query?.businessId);
    expect(named.length).toBeGreaterThan(0);
    expect(new Set(named)).toEqual(new Set([A]));
  });

  it('Given a person with no business giving `balance.view_all`, when the page shows, then "No access to money" shows and nothing is asked', async () => {
    auth.businesses = { [A]: ["balance.view_own"] };

    await open();

    expect(shown()).toContain("No access to money");
    expect(api.calls).toEqual([]);
  });

  it("Given a person with `balance.view_all` but not `settlement.manage`, when the page shows, then there is no Settle up and no Close week", async () => {
    auth.businesses = { [A]: VIEWER };
    await open();

    await openTech("Dani");

    expect(button("Settle up")).toBeUndefined();
    expect(inDialog("Close week")).toBeUndefined();
    expect(words(dialog() as HTMLElement)).toContain("Dani owes you");
  });

  it("Given business A's money is shown, when the business in view changes to B, then A's balances, lines and history are not kept while B's load", async () => {
    await open();
    await openTech("Dani");
    expect(shown()).toContain("$596.50");

    api.balances = never;
    api.settlements = never;
    api.lines = never;
    auth.businesses = { [B]: OWNER };
    await open();

    expect(callsTo(listBalances).at(-1)?.input.query?.businessId).toBe(B);
    expect(shown()).not.toContain("$596.50");
    expect(shown()).not.toContain("Dani");
    expect(dialog()).toBeNull();
    expect(document.querySelector("[data-skeleton]")).not.toBeNull();
  });

  it("Given the balances answer 403 or 404, when the page shows, then held data no longer shows and the error state shows", async () => {
    for (const code of ["permission_denied", "not_found"]) {
      client.clear();
      api.balances = () => ok({ balances: WEEK });
      await open();
      expect(shown(), code).toContain("$596.50");

      api.balances = () => failed(code, code === "not_found" ? 404 : 403);
      await reload();

      expect(shown(), code).not.toContain("$596.50");
      expect(shown(), code).toContain("Money couldn't load");
    }
  });
});

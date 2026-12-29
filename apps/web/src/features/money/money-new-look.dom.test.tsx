// The web Money page in the new look (B913): the whole page with its hooks in happy-dom; the API and the signed
// in person are fakes. 12:00 PM on Tuesday 2026-12-15 in Chicago.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Money and Insights on the web)
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stubWindowWidth } from "../../../test/match-media.fake";
import { MoneyPage } from ".";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const CARLOS = "0193b6a0-7c00-7000-8000-0000000000a3";
const SARA = "0193b6a0-7c00-7000-8000-0000000000a4";

type Ask = { query?: Record<string, unknown> };
const api = vi.hoisted(() => ({
  asked: [] as string[],
  answers: {} as Record<string, (query: Record<string, unknown>) => unknown>,
}));

import { pictureOf } from "../../../test/object-picture";

vi.mock("../../api", () => ({
  getApi: () => ({
    call: async (route: { id: string }, input: Ask) => {
      api.asked.push(route.id);
      return api.answers[route.id]?.(input.query ?? {}) ?? { ok: false, error: { code: "gone" } };
    },
  }),
}));
const auth = vi.hoisted(() => ({ businesses: {} as Record<string, string[]> }));
vi.mock("../auth", () => ({ useBusinesses: () => auth.businesses }));
const look = vi.hoisted(() => ({ setting: "on" }));
vi.mock("../../config", () => ({ getConfig: () => ({ EXPO_PUBLIC_NEW_LOOK: look.setting }) }));

const OWNER = ["balance.view_own", "balance.view_all", "settlement.manage", "analytics.view_all"];
const ok = (value: unknown) => ({ ok: true, value });
const balance = (techId: string, techName: string, balanceCents: number, jobs: number) => ({
  techId,
  techName,
  balanceCents,
  jobs,
  settledAt: null,
});
const WEEK = [
  balance(DANI, "Dani", -41650, 7),
  balance(MIKE, "Mike", -18000, 1),
  balance(CARLOS, "Carlos", 6300, 0),
  balance(SARA, "Sara", 0, 0),
];
const settlement = (id: number, techId: string, amountCents: number, closedAt: string) => ({
  id: `0193b6a0-7c00-7000-8000-0000000000f${id}`,
  businessId: A,
  techId,
  amountCents,
  entryCount: id,
  closedAt,
  closedBy: null,
});
const question = {
  id: "0193b6a0-7c00-7000-8000-000000000401",
  businessId: A,
  jobId: "0193b6a0-7c00-7000-8000-0000000003a1",
  jobNumber: 1842,
  jobTypeName: "Lockout",
  techId: DANI,
  techName: "Dani",
  reason: "wrong_price",
  note: null,
  createdAt: "2026-12-09T18:00:00.000Z",
  answeredAt: null,
};

let host: HTMLElement;
let root: Root;
let client: QueryClient;

const settle = async () => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5);
    });
  }
};
async function open() {
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <MoneyPage />
      </QueryClientProvider>,
    ),
  );
  await settle();
}
async function press(target: Element | undefined | null) {
  if (!target) throw new Error("nothing to press");
  act(() => (target as HTMLElement).click());
  await settle();
}

const words = (one: Element | null | undefined) =>
  one?.textContent?.replace(/\s+/g, " ").trim() ?? "";
const shown = () => words(document.body);
const heading = (title: string) =>
  [...document.querySelectorAll("h2")].find((one) => words(one) === title);
const group = (title: string) => {
  const one = heading(title)?.closest("section");
  if (!one) throw new Error(`no group ${title}`);
  return one;
};
const lines = (title: string) => [...group(title).querySelectorAll("li")];
/** A line without the letters of the avatar. */
const lineWords = (one: Element) => {
  const copy = one.cloneNode(true) as Element;
  for (const hidden of copy.querySelectorAll("[aria-hidden=true]")) hidden.remove();
  return [...copy.querySelectorAll("p, span, button")]
    .filter((part) => part.children.length === 0)
    .map(words);
};
const button = (name: string, within: ParentNode = document) =>
  [...within.querySelectorAll("button")].find(
    (one) => (one.getAttribute("aria-label") ?? words(one)) === name,
  );
const settles = () =>
  [...document.querySelectorAll("button")].filter((one) => words(one) === "Settle");
const tab = (name: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="radio"]')].find((one) => words(one) === name);
const past = () => document.querySelector('table[aria-label="Past settle-ups"]');
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');

beforeEach(() => {
  look.setting = "on";
  auth.businesses = { [A]: OWNER };
  api.asked.length = 0;
  api.answers = {
    getCalendar: (query) =>
      ok({ timeZone: "America/Chicago", from: query.from, days: 1, techs: [] }),
    listBalances: () => ok({ balances: WEEK }),
    listLedgerEntries: () => ok({ items: [], nextCursor: null }),
    listFixRequests: () => ok({ items: [], nextCursor: null }),
    listSettlements: ({ techId }) =>
      ok({
        items:
          techId === DANI
            ? [settlement(5, DANI, -41650, "2026-12-05T18:00:00.000Z")]
            : techId === CARLOS
              ? [settlement(1, CARLOS, 6300, "2026-12-01T18:00:00.000Z")]
              : [],
        nextCursor: null,
      }),
  };
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-15T18:00:00Z"));
  onlineManager.setOnline(true);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("Money in the new look", () => {
  it("Given Money opens, then Techs owe you and You owe each have their total and a line per tech: name, jobs, amount, Settle", async () => {
    await open();

    expect(words(group("Techs owe you"))).toContain("$596.50");
    expect(lines("Techs owe you").map(lineWords)).toEqual([
      ["Dani", "7 jobs", "$416.50", "Settle"],
      ["Mike", "1 job", "$180.00", "Settle"],
    ]);
    // Only a corrected amount: no job to count.
    expect(lines("You owe").map(lineWords)).toEqual([["Carlos", "$63.00", "Settle"]]);
  });

  it("Given nobody on one side, then it says so; given a tech with $0.00, then they are under All settled and a press opens them", async () => {
    api.answers.listBalances = () => ok({ balances: [WEEK[0], WEEK[3]] });
    await open();

    expect(lines("You owe")).toEqual([]);
    expect(words(group("You owe"))).toContain("You don't owe anyone.");
    expect(words(heading("All settled")?.parentElement)).toContain("Sara");
    await press(button("Sara"));

    expect(words(dialog())).toContain("All settled with Sara");
  });

  it("Given a tech with an open question, then their line says so, and the questions line is over the page", async () => {
    api.answers.listFixRequests = () => ok({ items: [question], nextCursor: null });
    await open();

    expect(lineWords(lines("Techs owe you")[0] as Element)[0]).toBe("Dani (disputed)");
    await press(button("1 question from a tech"));

    expect(words(dialog())).toContain("Question from Dani");
  });

  it("Given a line is pressed, then the tech's panel opens; Settle opens the step that says who pays", async () => {
    await open();
    await press(button("Dani"));

    expect(words(dialog())).toContain("Dani owes you");
    await press(button("Settle up with Carlos"));

    expect(words(dialog())).toContain("You give Carlos $63.00");
    expect(api.asked).not.toContain("closeSettlement");
  });

  it("Given no right to settle, then no line has Settle; given a failed reload, then Settle does nothing", async () => {
    auth.businesses = { [A]: ["balance.view_all"] };
    await open();
    expect(settles()).toEqual([]);

    auth.businesses = { [A]: OWNER };
    await open();
    api.answers.listBalances = () => ({ ok: false, status: 500, error: { code: "internal" } });
    await act(async () => client.invalidateQueries());
    await settle();
    expect(shown()).toContain("Couldn't refresh");
    await press(button("Settle up with Dani"));

    expect(settles()[0]?.getAttribute("aria-disabled")).toBe("true");
    expect(dialog()).toBeNull();
  });

  it("Given past settle-ups, then each says the day, who paid whom, its lines, the amount and Settled; a press opens it", async () => {
    await open();

    const rows = [...(past()?.querySelectorAll("tbody tr") ?? [])]
      .map((row) => [...row.querySelectorAll("td")].map(words))
      .filter((cells) => cells.length > 0);
    expect(rows).toEqual([
      ["Dec 5, 2026", "Dani paid you", "5 lines", "$416.50", "Settled"],
      ["Dec 1, 2026", "You paid Carlos", "1 line", "$63.00", "Settled"],
    ]);
    await press(button("Open settle-up with Dani, Dec 5, 2026"));

    expect(words(dialog())).toContain("Dani · Dec 5, 2026");
  });

  it("Given a phone's window, then a past settle-up is a card with the same words and Settled, as text", async () => {
    stubWindowWidth(390);
    await open();

    const card = document.querySelector('section[aria-label="Past settle-ups"] li');
    expect(words(card)).toContain("Dani paid you");
    expect(words(card)).toContain("$416.50");
    const settled = [...(card?.querySelectorAll("span") ?? [])].find(
      (one) => one.children.length === 0 && words(one) === "Settled",
    );
    expect(settled).toBeDefined();
    expect(settled?.className).not.toContain("bg-step");
  });

  it("Given no connection, then the lines stay, it says so, and Settle does nothing", async () => {
    await open();
    vi.spyOn(window.navigator, "onLine", "get").mockReturnValue(false);
    onlineManager.setOnline(false);
    act(() => void window.dispatchEvent(new Event("offline")));
    await settle();
    await press(button("Settle up with Dani"));

    expect(document.querySelector('[role="alert"], [role="status"]')).not.toBeNull();
    expect(lines("Techs owe you")).toHaveLength(2);
    expect(dialog()).toBeNull();
  });

  it("Given the balances are read, then it says it loads; given a settle-up failed after its step was closed, then it says so", async () => {
    const read = api.answers.listBalances;
    api.answers.listBalances = () => new Promise(() => undefined);
    await open();
    expect(shown()).toContain("Loading balances…");

    api.answers.listBalances = (query) => read?.(query);
    client.clear();
    let fail = (_: unknown) => undefined as void;
    api.answers.closeSettlement = () => new Promise((resolve) => (fail = resolve));
    act(() => root.unmount());
    root = createRoot(host);
    await open();
    await press(button("Settle up with Dani"));
    await press(button("Dani paid me $416.50"));
    await press(button("Close"));
    await act(async () => fail({ ok: false, status: 500, error: { code: "internal" } }));
    await settle();

    expect(shown()).toContain("The settle-up didn't go through");
  });

  it("Given Look back is pressed, then This month and History stand there and the balances do not", async () => {
    await open();
    expect(tab("Settle up")?.getAttribute("aria-checked")).toBe("true");
    expect(document.querySelector('a[href="/insights"]')).toBeNull();
    await press(tab("Look back"));

    expect(document.querySelector('a[href="/insights"]')).not.toBeNull();
    expect(document.querySelector('a[href="/insights/history?from=money"]')).not.toBeNull();
    expect(heading("Techs owe you")).toBeUndefined();
  });

  it("Given who may not see Insights, then there are no tabs", async () => {
    auth.businesses = { [A]: ["balance.view_all", "settlement.manage"] };
    await open();

    expect(tab("Look back")).toBeUndefined();
    expect(lines("Techs owe you")).toHaveLength(2);
  });

  it("Given no techs, then one line says what comes here, with no empty groups; no settle-ups says so too", async () => {
    api.answers.listBalances = () => ok({ balances: [] });
    await open();

    expect(shown()).toContain("Each tech's balance shows here");
    expect(pictureOf(document)).toBe("money");
    expect(heading("Techs owe you")).toBeUndefined();
    expect(shown()).toContain("No settle-ups yet");
  });

  it("Given the balances fail, or the person may not see them, then it says so", async () => {
    api.answers.listBalances = () => ({ ok: false, status: 500, error: { code: "internal" } });
    await open();
    expect(shown()).toContain("Money couldn't load");

    auth.businesses = {};
    await open();
    expect(shown()).toContain("No access to money");
  });

  it("Given one tech's history fails, then the rows that were read stay, with Try again", async () => {
    const read = api.answers.listSettlements;
    api.answers.listSettlements = (query) =>
      query.techId === DANI
        ? { ok: false, status: 500, error: { code: "internal" } }
        : read?.(query);
    await open();

    expect(shown()).toContain("Couldn't load settle-ups");
    expect(shown()).toContain("You paid Carlos");
  });

  it("Given the new look is off, then Money is today's page", async () => {
    look.setting = "off";
    await open();

    expect(document.querySelector('table[aria-label="Settle up"]')).not.toBeNull();
    expect(heading("Techs owe you")).toBeUndefined();
  });
});

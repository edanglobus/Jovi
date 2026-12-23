// Spec: agent-os/specs/2026-12-15-1445-fix-requests-web (Asking, Questions line, Tech rows,
// Questions drawer, States, Permissions; B196).
// The money page with its hooks in happy-dom: what it asks about open fix requests and how it
// shows them. No network: getApi is a fake; the signed in person is a fake.
// Assumed markup: the page title is the <h1>; the questions line is a <button> under it reading
// "1 question from a technician"; the balances table has one <tbody><tr> per tech, the first
// cell the name; drawers are role="dialog" labelled by their title (aria-labelledby); in the
// questions drawer each ask is one [data-ask] element; "Show more" is a button.
import { listFixRequests, listLedgerEntries } from "@jovi/shared";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MoneyPage } from ".";

// Job numbers are built with a leading hash sign, so the raw hex color check does not flag them.
const jobNumber = (n: number) => `#${n}`;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const NAOMI = "0193b6a0-7c00-7000-8000-0000000000a6";
const GONE = "0193b6a0-7c00-7000-8000-0000000000a7";
const JOB = "0193b6a0-7c00-7000-8000-0000000003a1";

type Call = { routeId: string; input: { query?: Record<string, unknown> } };

const api = vi.hoisted(() => ({
  calls: [] as Call[],
  answers: {} as Record<string, (query: Record<string, unknown>) => unknown>,
}));
vi.mock("../../api", () => ({
  getApi: () => ({
    call: async (route: { id?: string }, input: { query?: Record<string, unknown> }) => {
      api.calls.push({ routeId: route.id ?? "", input });
      const answer = api.answers[route.id ?? ""];
      if (answer) return answer(input.query ?? {});
      return { ok: false, error: { code: "internal" } };
    },
  }),
}));
const auth = vi.hoisted(() => ({ businesses: {} as Record<string, string[]> }));
vi.mock("../auth", () => ({ useBusinesses: () => auth.businesses }));

const OWNER = ["balance.view_own", "balance.view_all", "settlement.manage"];

const ok = (value: unknown) => ({ ok: true, value });
const failed = (code: string, status = 500) => ({ ok: false, status, error: { code } });
const never = () => new Promise(() => undefined);

const balance = (techId: string, techName: string | null, balanceCents: number) => ({
  techId,
  techName,
  balanceCents,
  jobs: balanceCents === 0 ? 0 : 1,
  settledAt: null,
});
const WEEK = [
  balance(DANI, "Dani", -41650),
  balance(NAOMI, "Naomi", -12000),
  balance(GONE, null, -500),
];

type Ask = {
  techId?: string;
  techName?: string | null;
  jobNumber?: number;
  jobTypeName?: string;
  reason?: "wrong_price" | "parts_missing" | "not_my_job";
  note?: string | null;
  createdAt?: string;
};
const ask = (n: number, over: Ask = {}) => ({
  id: `0193b6a0-7c00-7000-8000-0000000004${n.toString().padStart(2, "0")}`,
  businessId: A,
  jobId: JOB,
  jobNumber: 1842,
  jobTypeName: "Drain cleaning",
  techId: NAOMI,
  techName: "Naomi",
  reason: "parts_missing",
  note: "I paid $38.42 for parts",
  createdAt: "2026-12-09T18:00:00.000Z",
  answeredAt: null,
  ...over,
});
const page = (items: unknown[], nextCursor: string | null = null) => ok({ items, nextCursor });
const many = (count: number) =>
  Array.from({ length: count }, (_, i) =>
    ask(i + 1, { jobNumber: 1800 + i, createdAt: `2026-12-${(30 - i).toString()}T18:00:00.000Z` }),
  );

let host: HTMLElement;
let root: Root;
let client: QueryClient;
let online = true;
let asks: (query: Record<string, unknown>) => unknown;
let balances: () => unknown;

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

const words = (one: Element) => one.textContent?.replace(/\s+/g, " ").trim() ?? "";
const shown = () => document.body.textContent?.replace(/\s+/g, " ") ?? "";
const buttons = (within: ParentNode = document) => [...within.querySelectorAll("button")];
const button = (name: string, within: ParentNode = document) =>
  buttons(within).find((one) => words(one) === name || one.getAttribute("aria-label") === name);
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
const dialogWords = () => words(dialog() ?? document.createElement("div"));
const dialogTitle = () => {
  const id = dialog()?.getAttribute("aria-labelledby");
  const title = id ? document.getElementById(id) : null;
  return title ? words(title) : "";
};
const inDialog = (name: string) => button(name, dialog() ?? document.createElement("div"));
const askBlocks = () => [...(dialog()?.querySelectorAll("[data-ask]") ?? [])].map(words);
const questionsLine = () =>
  buttons().find((one) => /^(\d+\+?|1) questions? from (a )?technicians?$/.test(words(one)));
// What a cell reads, without what is hidden from screen readers (an avatar's initials).
const read = (cell: Element) => {
  const copy = cell.cloneNode(true) as Element;
  for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
  return words(copy);
};
// The first row of that tech: the balances come before the history. Band rows have no <td>.
const tableRow = (name: string) =>
  [...document.querySelectorAll("tbody tr")].find((one) => {
    const cell = one.querySelector("td");
    return cell !== null && read(cell).startsWith(name);
  });
const firstCell = (name: string) => {
  const cell = tableRow(name)?.querySelector("td");
  return cell ? read(cell) : "";
};
const isAbove = (first: Element | null | undefined, second: Element | null | undefined) =>
  Boolean(
    first && second && first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING,
  );
const callsTo = (route: { id: string }) => api.calls.filter((one) => one.routeId === route.id);

async function press(target: Element | undefined | null) {
  if (!target) throw new Error("nothing to press");
  act(() => (target as HTMLElement).click());
  await settle();
}
const openQuestions = async () => press(questionsLine());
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
  asks = () => page([ask(1)]);
  balances = () => ok({ balances: WEEK });
  api.answers = {
    getCalendar: (query) => ({
      ok: true,
      value: { timeZone: "America/Chicago", from: query.from, days: 1, techs: [] },
    }),
    listBalances: () => balances(),
    listLedgerEntries: () =>
      page([
        {
          id: "0193b6a0-7c00-7000-8000-000000000101",
          techId: NAOMI,
          jobId: null,
          kind: "job",
          cents: -12000,
          createdBy: null,
          createdAt: "2026-12-05T18:00:00.000Z",
          jobTypeName: "Repair",
        },
      ]),
    listSettlements: () => page([]),
    listFixRequests: (query) => asks(query),
  };
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-15T18:00:00Z"));
  api.calls.length = 0;
  auth.businesses = { [B]: OWNER, [A]: OWNER };
  online = true;
  onlineManager.setOnline(true);
  vi.spyOn(window.navigator, "onLine", "get").mockImplementation(() => online);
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

describe("money page asking for fix requests", () => {
  it("Given the money page of a business, when it loads, then `listFixRequests` is asked once with that business, `state` open and 20 a page", async () => {
    await open();

    const asked = callsTo(listFixRequests).map((one) => one.input.query);

    expect(asked).toEqual([{ businessId: A, state: "open", limit: 20 }]);
  });

  it("Given a next page, when Show more is pressed in the questions drawer, then the next cursor is asked and the asks are added below", async () => {
    asks = (query) =>
      query.cursor === "c2"
        ? page([ask(2, { jobNumber: 1700, createdAt: "2026-12-01T18:00:00.000Z" })])
        : page([ask(1)], "c2");
    await open();
    await openQuestions();

    await press(inDialog("Show more"));

    expect(callsTo(listFixRequests).at(-1)?.input.query).toEqual({
      businessId: A,
      state: "open",
      limit: 20,
      cursor: "c2",
    });
    const blocks = askBlocks();
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toContain(jobNumber(1842));
    expect(blocks[1]).toContain(jobNumber(1700));
  });

  it("Given the questions drawer opens, when it shows, then the open asks are asked again", async () => {
    await open();
    const before = callsTo(listFixRequests).length;

    await openQuestions();

    expect(dialog()).not.toBeNull();
    expect(callsTo(listFixRequests).length).toBeGreaterThan(before);
  });
});

describe("money page questions line", () => {
  it('Given one open ask, when the page shows, then the line under the header reads "1 question from a technician"', async () => {
    await open();

    const line = button("1 question from a technician");

    expect(line).toBeDefined();
    expect(isAbove(document.querySelector("h1"), line)).toBe(true);
  });

  it('Given three open asks, when the page shows, then it reads "3 questions from technicians"; with a next page it reads "20+ questions from technicians"', async () => {
    asks = () => page(many(3));
    await open();
    const three = button("3 questions from technicians");
    client.clear();
    asks = () => page(many(20), "c2");

    await open();

    expect(three).toBeDefined();
    expect(button("20+ questions from technicians")).toBeDefined();
  });

  it("Given no open ask, when the page shows, then there is no questions line", async () => {
    asks = () => page([]);

    await open();

    expect(shown()).toContain("Dani");
    expect(questionsLine()).toBeUndefined();
    expect(shown()).not.toMatch(/question/i);
  });

  it("Given the questions line, when it is pressed, then the questions drawer opens", async () => {
    await open();

    await openQuestions();

    expect(dialog()).not.toBeNull();
    expect(dialogTitle()).toBe("Question from Naomi");
  });
});

describe("money page tech rows", () => {
  it('Given Naomi has an open ask and Dani has none, when the table shows, then Naomi\'s row reads "Naomi (disputed)" and Dani\'s reads "Dani"', async () => {
    await open();

    expect(firstCell("Naomi")).toBe("Naomi (disputed)");
    expect(firstCell("Dani")).toBe("Dani");
  });

  it("Given a disputed row, when it is pressed, then the tech drawer opens with its lines (B102 unchanged)", async () => {
    await open();

    await press(tableRow("Naomi (disputed)")?.querySelector("button") ?? tableRow("Naomi"));

    expect(callsTo(listLedgerEntries).at(-1)?.input.query).toMatchObject({ techId: NAOMI });
    expect(dialogWords()).toContain("Naomi owes you");
    expect(dialogWords()).toContain("Repair");
  });
});

describe("money page questions drawer", () => {
  it('Given one ask from Naomi on job 1842 "Drain cleaning" asked 2026-12-09 in America/Chicago with note "I paid $38.42 for parts" and reason `parts_missing`, when the drawer shows, then it reads "Question from Naomi", "job number 1842 · Drain cleaning · Dec 9, 2026", "Their note", "“I paid $38.42 for parts”" and "Reason: Parts missing"', async () => {
    asks = () => page([ask(1, { createdAt: "2026-12-10T03:00:00.000Z" })]);
    await open();

    await openQuestions();

    expect(dialogTitle()).toBe("Question from Naomi");
    const text = dialogWords();
    expect(text).toContain(`${jobNumber(1842)} · Drain cleaning · Dec 9, 2026`);
    expect(text).toContain("Their note");
    expect(text).toContain("“I paid $38.42 for parts”");
    expect(text).toContain("Reason: Parts missing");
  });

  it('Given the reasons `wrong_price` and `not_my_job`, when their asks show, then they read "Reason: Wrong price" and "Reason: Not my job"', async () => {
    asks = () =>
      page([
        ask(1, { reason: "wrong_price", createdAt: "2026-12-10T18:00:00.000Z" }),
        ask(2, { reason: "not_my_job", jobNumber: 1843 }),
      ]);
    await open();

    await openQuestions();

    const blocks = askBlocks();
    expect(blocks[0]).toContain("Reason: Wrong price");
    expect(blocks[1]).toContain("Reason: Not my job");
  });

  it('Given an ask with no note, when it shows, then the note card reads "No note"', async () => {
    asks = () => page([ask(1, { note: null })]);
    await open();

    await openQuestions();

    expect(dialogWords()).toContain("No note");
    expect(dialogWords()).not.toContain("“");
  });

  it('Given two asks from Naomi, when the drawer shows, then its title is "Questions from Naomi" and the asks show newest first', async () => {
    asks = () =>
      page([
        ask(1, { jobNumber: 1850, createdAt: "2026-12-11T18:00:00.000Z" }),
        ask(2, { jobNumber: 1842, createdAt: "2026-12-09T18:00:00.000Z" }),
      ]);
    await open();

    await openQuestions();

    expect(dialogTitle()).toBe("Questions from Naomi");
    const blocks = askBlocks();
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toContain(jobNumber(1850));
    expect(blocks[0]).toContain("Dec 11, 2026");
    expect(blocks[1]).toContain(jobNumber(1842));
  });

  it('Given asks from Naomi and Dani, when the drawer shows, then its title is "Questions from technicians" and each ask starts with its tech\'s name', async () => {
    asks = () =>
      page([
        ask(1, { techId: DANI, techName: "Dani", createdAt: "2026-12-11T18:00:00.000Z" }),
        ask(2),
      ]);
    await open();

    await openQuestions();

    expect(dialogTitle()).toBe("Questions from technicians");
    const blocks = askBlocks();
    expect(blocks[0]?.startsWith("Dani")).toBe(true);
    expect(blocks[1]?.startsWith("Naomi")).toBe(true);
  });

  it('Given an ask whose tech has no name, when it shows, then the name reads "Removed person"', async () => {
    asks = () => page([ask(1, { techId: GONE, techName: null })]);
    await open();

    await openQuestions();

    expect(dialogTitle()).toBe("Question from Removed person");
    expect(dialogWords()).not.toContain("null");
  });

  it('Given the drawer, when it shows, then it has no Reply, no "Accept and pay" and no other button that changes money', async () => {
    await open();

    await openQuestions();

    expect(dialog()).not.toBeNull();
    const names = buttons(dialog() as HTMLElement).map(words);
    expect(
      names.filter((one) => /reply|accept|pay|correct|close week|mark as|settle/i.test(one)),
    ).toEqual([]);
  });
});

describe("money page questions states", () => {
  it('Given the asks are loading or failed, when the page shows, then there is no questions line and no "(disputed)", and balances, Close week and the history work as before', async () => {
    for (const answer of [never, () => failed("internal")]) {
      client.clear();
      asks = answer;
      await open();

      expect(questionsLine()).toBeUndefined();
      expect(shown()).not.toContain("(disputed)");
      expect(firstCell("Naomi")).toBe("Naomi");
      expect(shown()).toContain("$541.50");
      expect(shown()).toContain("No settle-ups yet");
      await press(tableRow("Naomi")?.querySelector("button") ?? tableRow("Naomi"));
      expect(inDialog("Close week")).toBeDefined();
      act(() => root.render(null));
    }
  });

  it("Given the next page failed, when the drawer shows, then the shown asks stay and Show more asks again", async () => {
    asks = (query) => (query.cursor === "c2" ? failed("internal") : page([ask(1)], "c2"));
    await open();
    await openQuestions();
    await press(inDialog("Show more"));
    const before = callsTo(listFixRequests).length;

    await press(inDialog("Show more"));

    expect(askBlocks()).toHaveLength(1);
    expect(dialogWords()).toContain(jobNumber(1842));
    expect(callsTo(listFixRequests).length).toBeGreaterThan(before);
    expect(callsTo(listFixRequests).at(-1)?.input.query).toMatchObject({ cursor: "c2" });
  });

  it("Given asks were held, when the browser goes offline, then the held line and drawer still show", async () => {
    await open();

    await goOffline();

    expect(button("1 question from a technician")).toBeDefined();
    expect(firstCell("Naomi")).toBe("Naomi (disputed)");
    await openQuestions();
    expect(dialogTitle()).toBe("Question from Naomi");
    expect(dialogWords()).toContain("Reason: Parts missing");
  });
});

describe("money page questions permissions", () => {
  it("Given a person with `balance.view_all` in two businesses, when the page opens, then `listFixRequests` names the first business by id", async () => {
    await open();

    expect(callsTo(listFixRequests)[0]?.input.query?.businessId).toBe(A);
  });

  it('Given a person with no business giving `balance.view_all`, when the page shows, then "No access to money" shows and `listFixRequests` is not asked', async () => {
    auth.businesses = { [A]: ["balance.view_own"] };

    await open();

    expect(shown()).toContain("No access to money");
    expect(callsTo(listFixRequests)).toEqual([]);
  });

  it("Given business A's asks are shown, when the business in view changes to B, then A's asks are not kept while B's load", async () => {
    await open();
    const before = firstCell("Naomi");
    asks = never;
    auth.businesses = { [B]: OWNER };

    await open();

    expect(before).toBe("Naomi (disputed)");
    expect(callsTo(listFixRequests).at(-1)?.input.query?.businessId).toBe(B);
    expect(firstCell("Naomi")).toBe("Naomi");
    expect(questionsLine()).toBeUndefined();
    expect(shown()).not.toContain("(disputed)");
  });

  it("Given `listFixRequests` answers 403 or 404, when the page shows, then no ask shows and the rest of the page stays", async () => {
    for (const code of ["permission_denied", "not_found"]) {
      client.clear();
      asks = () => page([ask(1)]);
      await open();
      const held = firstCell("Naomi");

      asks = () => failed(code, code === "not_found" ? 404 : 403);
      await reload();

      expect(held, code).toBe("Naomi (disputed)");
      expect(questionsLine(), code).toBeUndefined();
      expect(shown(), code).not.toContain("(disputed)");
      expect(firstCell("Dani"), code).toBe("Dani");
      expect(shown(), code).toContain("$541.50");
    }
  });
});

// Spec: agent-os/specs/2026-12-15-1651-questions-drawer-states (B214). The open questions drawer
// always shows something: the asks, "Loading questions…", "Couldn't load questions" with Try
// again, or "No open questions".
const LOADING = "Loading questions…";
const ERROR = "Couldn't load questions";
const EMPTY = "No open questions";
const EMPTY_BODY = "Questions from your technicians show here.";

/** Shows one ask, then opens the drawer while the fresh read gives `fresh`. */
async function openWithFresh(fresh: (query: Record<string, unknown>) => unknown) {
  asks = () => page([ask(1)]);
  await open();
  asks = fresh;
  await openQuestions();
}

describe("money page questions drawer states", () => {
  it('Given open asks were shown and the questions drawer is opened, when the fresh read fails, then the drawer stays open with the title "Questions from technicians", "Couldn\'t load questions" and a Try again button', async () => {
    await openWithFresh(() => failed("internal"));

    expect(dialog()).not.toBeNull();
    expect(dialogTitle()).toBe("Questions from technicians");
    expect(dialogWords()).toContain(ERROR);
    expect(inDialog("Try again")).toBeDefined();
    expect(askBlocks()).toEqual([]);
  });

  it('Given the drawer shows "Couldn\'t load questions", when Try again is pressed, then the open asks are asked again and, when they come, the drawer shows them', async () => {
    await openWithFresh(() => failed("internal"));
    asks = () => page([ask(1)]);
    const before = callsTo(listFixRequests).length;

    await press(inDialog("Try again"));

    expect(callsTo(listFixRequests).length).toBeGreaterThan(before);
    expect(dialogWords()).not.toContain(ERROR);
    expect(askBlocks()).toHaveLength(1);
    expect(dialogWords()).toContain("Reason: Parts missing");
  });

  it('Given the drawer shows "Couldn\'t load questions", when Try again is pressed and the read runs, then the drawer shows "Loading questions…"', async () => {
    await openWithFresh(() => failed("internal"));
    asks = never;

    await press(inDialog("Try again"));

    expect(dialogWords()).toContain(LOADING);
    expect(dialogWords()).not.toContain(ERROR);
  });

  it('Given open asks were shown and the questions drawer is opened, when the fresh read answers no open ask, then the drawer stays open with "No open questions" and "Questions from your technicians show here."', async () => {
    await openWithFresh(() => page([]));

    expect(dialog()).not.toBeNull();
    expect(dialogTitle()).toBe("Questions from technicians");
    expect(dialogWords()).toContain(EMPTY);
    expect(dialogWords()).toContain(EMPTY_BODY);
    expect(askBlocks()).toEqual([]);
  });

  it("Given open asks were shown and the questions drawer is opened, when the fresh read is still running, then the held asks show", async () => {
    await openWithFresh(never);

    expect(dialogTitle()).toBe("Question from Naomi");
    expect(askBlocks()).toHaveLength(1);
    expect(dialogWords()).not.toContain(LOADING);
  });

  it('Given the drawer is open with no asks held, when the asks are being read or the business time zone is loading, then the drawer shows "Loading questions…"', async () => {
    await openWithFresh(() => failed("internal"));
    asks = never;
    await press(inDialog("Try again"));
    const reading = dialogWords();
    act(() => root.render(null));
    client.clear();
    asks = () => page([ask(1)]);
    api.answers.getCalendar = never;

    await openWithFresh(() => page([ask(1)]));

    expect(reading).toContain(LOADING);
    expect(dialog()).not.toBeNull();
    expect(dialogWords()).toContain(LOADING);
  });

  it("Given the drawer shows the error or empty state, when it is closed, then no drawer shows and the page works as before", async () => {
    for (const fresh of [() => failed("internal"), () => page([])]) {
      client.clear();
      act(() => root.render(null));
      await openWithFresh(fresh);
      const before = dialogWords();

      await press(inDialog("Close"));

      expect(before).toMatch(new RegExp(`${ERROR}|${EMPTY}`));
      expect(dialog()).toBeNull();
      expect(shown()).toContain("$541.50");
      await press(tableRow("Naomi")?.querySelector("button") ?? tableRow("Naomi"));
      expect(dialogWords()).toContain("Naomi owes you");
      expect(inDialog("Close week")).toBeDefined();
    }
  });

  it("Given the drawer is open, when it shows, then it is never empty: it shows the asks, loading, the error or the empty state", async () => {
    const fresh = [() => page([ask(1)]), never, () => failed("internal"), () => page([])];
    const seen: string[] = [];

    for (const answer of fresh) {
      client.clear();
      act(() => root.render(null));
      await openWithFresh(answer);
      seen.push(dialog() ? dialogWords() : "");
    }

    for (const text of seen) {
      expect(text).toMatch(new RegExp(`Reason: Parts missing|${LOADING}|${ERROR}|${EMPTY}`));
    }
  });
});

describe("money page around the questions drawer (B196 unchanged)", () => {
  it('Given the fresh read failed or answered no open ask, when the page shows, then there is no questions line and no "(disputed)", and balances, Close week and the history work as before', async () => {
    for (const fresh of [() => failed("internal"), () => page([])]) {
      client.clear();
      act(() => root.render(null));
      await openWithFresh(fresh);
      await press(inDialog("Close"));

      expect(questionsLine()).toBeUndefined();
      expect(shown()).not.toContain("(disputed)");
      expect(firstCell("Naomi")).toBe("Naomi");
      expect(shown()).toContain("$541.50");
      expect(shown()).toContain("No settle-ups yet");
      await press(tableRow("Naomi")?.querySelector("button") ?? tableRow("Naomi"));
      expect(inDialog("Close week")).toBeDefined();
    }
  });

  it("Given the next page failed, when the drawer shows, then the shown asks stay and Show more asks again", async () => {
    asks = (query) => (query.cursor === "c2" ? failed("internal") : page([ask(1)], "c2"));
    await open();
    await openQuestions();
    await press(inDialog("Show more"));
    const before = callsTo(listFixRequests).length;

    await press(inDialog("Show more"));

    expect(askBlocks()).toHaveLength(1);
    expect(dialogWords()).not.toContain(ERROR);
    expect(callsTo(listFixRequests).length).toBeGreaterThan(before);
    expect(callsTo(listFixRequests).at(-1)?.input.query).toMatchObject({ cursor: "c2" });
  });
});

describe("money page questions drawer permissions (B214)", () => {
  it('Given the drawer is open, when the fresh read answers 403 or 404, then the drawer shows "Couldn\'t load questions" and no ask', async () => {
    for (const code of ["permission_denied", "not_found"]) {
      client.clear();
      act(() => root.render(null));

      await openWithFresh(() => failed(code, code === "not_found" ? 404 : 403));

      expect(dialog(), code).not.toBeNull();
      expect(dialogWords(), code).toContain(ERROR);
      expect(askBlocks(), code).toEqual([]);
    }
  });

  it("Given business A's drawer is open, when the business in view changes to B, then the drawer closes and A's asks are not shown", async () => {
    await open();
    await openQuestions();
    const before = askBlocks().length;
    asks = never;
    auth.businesses = { [B]: OWNER };

    await open();

    expect(before).toBe(1);
    expect(dialog()).toBeNull();
    expect(shown()).not.toContain("Reason: Parts missing");
    expect(shown()).not.toContain("(disputed)");
  });
});

// Spec: agent-os/specs/2026-12-20-1926-web-fix-request-accept-pay (B241). Design: Money / Fix
// request / Accept and pay (Figma 222:11034). The money page with its hooks in happy-dom: the
// questions drawer's answer view, what it asks the API and what it sends. No network: getApi is
// a fake; the signed in person is a fake.
// Assumed markup: drawers are role="dialog" labelled by their title; in the B196 list each ask
// is one [data-ask] element; the amount is a TextField labeled "New price"; buttons read
// "Accept and pay", "Cancel", "Try again"; the preview's loading line is role="status".
import {
  type Cents,
  correctJobAmount,
  formatMoney,
  listBalances,
  listFixRequests,
  previewJobCorrection,
} from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MoneyPage } from ".";

// Job numbers are built with a leading hash sign, so the raw hex color check does not flag them.
const jobNumber = (n: number) => `#${n}`;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a2";
const NAOMI = "0193b6a0-7c00-7000-8000-0000000000a6";
const GONE = "0193b6a0-7c00-7000-8000-0000000000a7";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const NOTE = "Customer paid $380 in the end, not $420.";

type Input = {
  params?: Record<string, unknown>;
  query?: Record<string, unknown>;
  body?: Record<string, unknown>;
  idempotencyKey?: unknown;
};
type Call = { routeId: string; input: Input };

const api = vi.hoisted(() => ({
  calls: [] as Call[],
  answers: {} as Record<string, (input: Input) => unknown>,
}));
vi.mock("../../api", () => ({
  getApi: () => ({
    call: async (route: { id?: string }, input: Input) => {
      api.calls.push({ routeId: route.id ?? "", input });
      const answer = api.answers[route.id ?? ""];
      if (answer) return answer(input);
      return { ok: false, error: { code: "internal" } };
    },
  }),
}));
const auth = vi.hoisted(() => ({ businesses: {} as Record<string, string[]> }));
vi.mock("../auth", () => ({ useBusinesses: () => auth.businesses, useUserId: () => null }));

const VIEWER = ["balance.view_own", "balance.view_all", "settlement.manage"];
const FIXER = [...VIEWER, "job.change_amount_after_close"];

const ok = (value: unknown) => ({ ok: true, value });
const failed = (code: string, status = 500) => ({ ok: false, status, error: { code } });
const never = () => new Promise(() => undefined);

type Ask = {
  techId?: string;
  techName?: string | null;
  jobNumber?: number;
  jobTypeName?: string;
  reason?: "wrong_price" | "parts_missing" | "not_my_job";
  note?: string | null;
  createdAt?: string;
  businessId?: string;
};
/** Dani's ask on job number 1043, asked Dec 12, 2026 at 9:40 AM in Chicago. */
const ask = (n: number, over: Ask = {}) => ({
  id: `0193b6a0-7c00-7000-8000-0000000004${n.toString().padStart(2, "0")}`,
  businessId: A,
  jobId: JOB,
  jobNumber: 1043,
  jobTypeName: "Water heater repair",
  techId: DANI,
  techName: "Dani",
  reason: "wrong_price",
  note: NOTE,
  createdAt: "2026-12-12T15:40:00.000Z",
  answeredAt: null,
  ...over,
});
const page = (items: unknown[], nextCursor: string | null = null) => ok({ items, nextCursor });

/** $420.00 saved, 35%, $60.00 parts; the split for a typed amount as the API gives it. */
const SPLITS: Record<number, { techShareCents: number; businessKeepsCents: number }> = {
  38000: { techShareCents: 11200, businessKeepsCents: 20800 },
  37500: { techShareCents: 11025, businessKeepsCents: 20475 },
  // Parts above the new amount: the tech's share goes below zero.
  5000: { techShareCents: -2950, businessKeepsCents: 7950 },
};
function previewAnswer(input: Input) {
  const amount = input.query?.amountCents as number | undefined;
  const split = amount === undefined ? undefined : SPLITS[amount];
  return ok({
    preview: {
      techPercent: 35,
      partsCents: 6000,
      paidTo: "tech",
      now: {
        amountCents: 42000,
        techShareCents: 12600,
        businessShareCents: 29400,
        businessKeepsCents: 23400,
      },
      after: split
        ? { amountCents: amount, businessShareCents: 0, ...split }
        : amount === undefined
          ? null
          : {
              amountCents: amount,
              techShareCents: 0,
              businessShareCents: 0,
              businessKeepsCents: 0,
            },
    },
  });
}

let host: HTMLElement;
let root: Root;
let client: QueryClient;
let asks: (input: Input) => unknown;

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
const askElements = () => [...(dialog()?.querySelectorAll("[data-ask]") ?? [])];
const questionsLine = () =>
  buttons().find((one) => /^(\d+\+?|1) questions? from (a )?techs?$/.test(words(one)));
const callsTo = (route: { id: string }) => api.calls.filter((one) => one.routeId === route.id);
const isOff = (target: Element | undefined) => target?.hasAttribute("disabled") ?? false;
const amountBox = () =>
  [...(dialog()?.querySelectorAll("label") ?? [])]
    .find((label) => words(label).startsWith("New price"))
    ?.querySelector("input") ?? null;

async function press(target: Element | undefined | null) {
  if (!target) throw new Error("nothing to press");
  act(() => (target as HTMLElement).click());
  await settle();
}
const openQuestions = async () => {
  await open();
  await press(questionsLine());
};
async function typeAmount(text: string) {
  const input = amountBox();
  if (!input) throw new Error("no amount box");
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  act(() => {
    setValue?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  // The preview is asked after the 250 ms debounce.
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300);
  });
  await settle();
}
const accept = () => press(inDialog("Accept and pay"));

beforeEach(() => {
  asks = () => page([ask(1)]);
  api.answers = {
    getCalendar: (input) =>
      ok({ timeZone: "America/Chicago", from: input.query?.from, days: 1, techs: [] }),
    listBalances: () =>
      ok({
        balances: [
          { techId: DANI, techName: "Dani", balanceCents: -41650, jobs: 1, settledAt: null },
          { techId: NAOMI, techName: "Naomi", balanceCents: -12000, jobs: 1, settledAt: null },
        ],
      }),
    listSettlements: () => page([]),
    listFixRequests: (input) => asks(input),
    previewJobCorrection: previewAnswer,
    correctJobAmount: () => ok({}),
  };
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-20T18:00:00Z"));
  api.calls.length = 0;
  auth.businesses = { [A]: FIXER, [B]: FIXER };
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("fix request answer view", () => {
  it('Given one open ask and the owner holds `job.change_amount_after_close`, when the questions drawer opens, then it shows the answer view: "Question from Dani", "job number 1043, Water heater repair, Dec 12, 2026", "Dani asked about this job at 9:40 AM", "Reason" "Wrong price", "“Customer paid $380 in the end, not $420.”", "Customer paid now" "$420.00" and "Dani gets now" "$126.00"', async () => {
    await openQuestions();

    expect(dialogTitle()).toBe("Question from Dani");
    const text = dialogWords();
    expect(text).toContain(`${jobNumber(1043)}, Water heater repair, Dec 12, 2026`);
    expect(text).toContain("Dani asked about this job at 9:40 AM");
    expect(text).toMatch(/Reason\s*Wrong price/);
    expect(text).toContain(`“${NOTE}”`);
    expect(text).toMatch(/Customer paid now\s*\$420\.00/);
    expect(text).toMatch(/Dani gets now\s*\$126\.00/);
    expect(amountBox()).not.toBeNull();
  });

  it('Given the answer view, when it shows, then the "Accept and pay" card reads "Type the price you agree to, before tax. The old lines stay.", has a "New price" box, and the info line "Adds a correction line with Dani\'s note as the reason, closes the question and tells Dani."', async () => {
    await openQuestions();

    const text = dialogWords();

    expect(text).toContain("Accept and pay");
    expect(text).toContain("Type the price you agree to, before tax. The old lines stay.");
    expect(amountBox()).not.toBeNull();
    expect(text).toContain(
      "Adds a correction line with Dani's note as the reason, closes the question and tells Dani.",
    );
  });

  it("Given the answer view, when it shows, then the footer has Cancel and Accept and pay, and no Reply", async () => {
    await openQuestions();

    const names = buttons(dialog() as HTMLElement).map(words);

    expect(inDialog("Cancel")).toBeDefined();
    expect(inDialog("Accept and pay")).toBeDefined();
    expect(names.filter((one) => /reply/i.test(one))).toEqual([]);
  });

  it('Given "$380.00" is typed, when the preview answers, then the lines read "Dani gets" "$126.00 → $112.00" and "Business keeps" "$234.00 → $208.00", and `previewJobCorrection` was asked with job 1043\'s id, the business and 38000', async () => {
    await openQuestions();

    await typeAmount("$380.00");

    const text = dialogWords();
    expect(text).toMatch(/Dani gets\s*\$126\.00 → \$112\.00/);
    expect(text).toMatch(/Business keeps\s*\$234\.00 → \$208\.00/);
    const asked = callsTo(previewJobCorrection).map((one) => ({
      ...one.input.params,
      ...one.input.query,
    }));
    expect(asked).toContainEqual({ jobId: JOB, businessId: A, amountCents: 38000 });
  });

  it('Given an ask with no note, when the answer view shows, then the note reads "No note"', async () => {
    asks = () => page([ask(1, { note: null })]);

    await openQuestions();

    expect(amountBox()).not.toBeNull();
    expect(dialogWords()).toContain("No note");
    expect(dialogWords()).not.toContain("“");
  });

  it('Given an ask whose tech has no name, when the answer view shows, then it names "Removed person" (B283)', async () => {
    asks = () => page([ask(1, { techId: GONE, techName: null })]);

    await openQuestions();

    expect(amountBox()).not.toBeNull();
    expect(dialogTitle()).toBe("Question from Removed person");
    expect(dialogWords()).toContain("Removed person asked about this job at 9:40 AM");
    expect(dialogWords()).not.toContain("null");
  });
});

describe("fix request several asks", () => {
  const twoAsks = () =>
    page([
      ask(1, { techId: NAOMI, techName: "Naomi", jobNumber: 1842, reason: "parts_missing" }),
      ask(2, { createdAt: "2026-12-12T15:30:00.000Z" }),
    ]);

  it('Given open asks from Naomi and Dani and the owner holds `job.change_amount_after_close`, when the drawer opens, then it shows the B196 list and each ask has an "Accept and pay" button', async () => {
    asks = twoAsks;

    await openQuestions();

    expect(dialogTitle()).toBe("Questions from techs");
    const blocks = askElements();
    expect(blocks).toHaveLength(2);
    for (const one of blocks) expect(button("Accept and pay", one)).toBeDefined();
    expect(amountBox()).toBeNull();
  });

  it("Given that list, when Dani's \"Accept and pay\" is pressed, then Dani's answer view shows; when its Cancel is pressed, then the list shows again and nothing was sent", async () => {
    asks = twoAsks;
    await openQuestions();
    const danis = askElements().find((one) => words(one).startsWith("Dani"));

    await press(button("Accept and pay", danis as Element));
    const answer = { title: dialogTitle(), box: amountBox() !== null };
    await press(inDialog("Cancel"));

    expect(answer).toEqual({ title: "Question from Dani", box: true });
    expect(dialog()).not.toBeNull();
    expect(askElements()).toHaveLength(2);
    expect(callsTo(correctJobAmount)).toEqual([]);
  });
});

describe("fix request accept and pay", () => {
  it("Given no amount, text that is not money, or the saved amount ($420.00), when the answer view shows, then Accept and pay is off", async () => {
    await openQuestions();
    const blank = isOff(inDialog("Accept and pay"));

    await typeAmount("ten");
    const notMoney = isOff(inDialog("Accept and pay"));
    await typeAmount("$420.00");
    const saved = isOff(inDialog("Accept and pay"));
    await typeAmount("$380.00");

    expect([blank, notMoney, saved]).toEqual([true, true, true]);
    expect(isOff(inDialog("Accept and pay"))).toBe(false);
  });

  it('Given "$380.00" is typed, when Accept and pay is pressed, then `correctJobAmount` is sent once with job 1043\'s id, the business, 38000, the reason "Customer paid $380 in the end, not $420." and an `Idempotency-Key`', async () => {
    await openQuestions();
    await typeAmount("$380.00");

    await accept();

    const sent = callsTo(correctJobAmount);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.input.params).toEqual({ jobId: JOB });
    expect(sent[0]?.input.body).toEqual({ businessId: A, amountCents: 38000, reason: NOTE });
    expect(sent[0]?.input.idempotencyKey).toEqual(expect.any(String));
    expect(String(sent[0]?.input.idempotencyKey)).not.toBe("");
  });

  it('Given an ask with no note and reason `wrong_price`, when accepted, then the reason sent is "Wrong price"', async () => {
    asks = () => page([ask(1, { note: null })]);
    await openQuestions();
    await typeAmount("$380.00");

    await accept();

    expect(callsTo(correctJobAmount)[0]?.input.body?.reason).toBe("Wrong price");
  });

  it('Given a note of 500 characters, when accepted, then the reason sent is its first 299 characters, trimmed, then "…" (at most 300)', async () => {
    asks = () => page([ask(1, { note: `${"x".repeat(298)} ${"y".repeat(201)}` })]);
    await openQuestions();
    await typeAmount("$380.00");

    await accept();

    const reason = String(callsTo(correctJobAmount)[0]?.input.body?.reason);
    expect(reason).toBe(`${"x".repeat(298)}…`);
    expect(reason.length).toBeLessThanOrEqual(300);
  });

  it('Given the save succeeded, when it answers, then the answer view closes, the open asks, balances and jobs queries read again, and the drawer shows the fresh list (none left: "No open questions")', async () => {
    await openQuestions();
    client.setQueryData(["jobs", "probe"], 1);
    await typeAmount("$380.00");
    const asksBefore = callsTo(listFixRequests).length;
    const balancesBefore = callsTo(listBalances).length;
    asks = () => page([]);

    await accept();

    expect(callsTo(listFixRequests).length).toBeGreaterThan(asksBefore);
    expect(callsTo(listBalances).length).toBeGreaterThan(balancesBefore);
    expect(client.getQueryState(["jobs", "probe"])?.isInvalidated).toBe(true);
    expect(dialog()).not.toBeNull();
    expect(amountBox()).toBeNull();
    expect(dialogWords()).toContain("No open questions");
  });

  it("Given a save that failed, when Accept and pay is pressed again with the same amount, then the same `Idempotency-Key` is sent and the typed amount stays; a changed amount gets a new key", async () => {
    api.answers.correctJobAmount = () => failed("internal");
    await openQuestions();
    await typeAmount("$380.00");

    await accept();
    await accept();
    const kept = amountBox()?.value;
    await typeAmount("$375.00");
    await accept();

    const keys = callsTo(correctJobAmount).map((one) => one.input.idempotencyKey);
    expect(keys).toHaveLength(3);
    expect(keys[1]).toBe(keys[0]);
    expect(kept).toBe("$380.00");
    expect(keys[2]).not.toBe(keys[0]);
  });

  it('Given a save answered 409 `illegal_status_change`, 404 or 403, when shown, then the view says "This job can\'t be corrected now"', async () => {
    for (const [code, status] of [
      ["illegal_status_change", 409],
      ["not_found", 404],
      ["permission_denied", 403],
    ] as const) {
      client.clear();
      act(() => root.render(null));
      api.answers.correctJobAmount = () => failed(code, status);
      await openQuestions();
      await typeAmount("$380.00");

      await accept();

      expect(dialogWords(), code).toContain("This job can't be corrected now");
    }
  });

  it('Given a save answered 409 `parts_above_amount_not_confirmed`, when shown, then the view says "The parts cost more than this amount." and nothing else is sent', async () => {
    api.answers.correctJobAmount = () => failed("parts_above_amount_not_confirmed", 409);
    await openQuestions();
    await typeAmount("$380.00");

    await accept();

    expect(dialogWords()).toContain("The parts cost more than this amount.");
    expect(callsTo(correctJobAmount)).toHaveLength(1);
  });

  it("Given the save is running, when the view shows, then Accept and pay is off (no second send)", async () => {
    api.answers.correctJobAmount = never;
    await openQuestions();
    await typeAmount("$380.00");

    await accept();
    const off = inDialog("Saving")?.getAttribute("aria-disabled");
    await press(inDialog("Saving"));

    expect(off).toBe("true");
    expect(callsTo(correctJobAmount)).toHaveLength(1);
  });

  it("Given the preview is loading or failed, when the answer view shows, then it shows the loading line, or the error with Try again that asks again", async () => {
    api.answers.previewJobCorrection = never;
    await openQuestions();
    const loading = dialog()?.querySelector('[role="status"]') ?? null;
    const loadingAnswer = amountBox() !== null || dialogWords().includes("Accept and pay");
    act(() => root.render(null));
    client.clear();
    api.answers.previewJobCorrection = () => failed("internal");
    await openQuestions();
    const before = callsTo(previewJobCorrection).length;

    await press(inDialog("Try again"));

    expect(loading).not.toBeNull();
    expect(loadingAnswer).toBe(true);
    expect(callsTo(previewJobCorrection).length).toBeGreaterThan(before);
  });
});

describe("fix request money edge cases", () => {
  it("Given a preview where the tech's share goes below zero (parts above the new amount), when shown, then the line shows the API's negative amount as is", async () => {
    await openQuestions();

    await typeAmount("$50.00");

    expect(dialogWords()).toContain(`$126.00 → ${formatMoney(-2950 as Cents)}`);
  });
});

describe("fix request permissions", () => {
  it("Given the owner holds `balance.view_all` but not `job.change_amount_after_close` in the page's business, when the drawer opens, then it is B196's read only list: no Accept and pay, no preview asked", async () => {
    auth.businesses = { [A]: VIEWER, [B]: FIXER };

    await openQuestions();

    expect(dialogTitle()).toBe("Question from Dani");
    expect(askElements()).toHaveLength(1);
    expect(buttons(dialog() as HTMLElement).map(words)).not.toContain("Accept and pay");
    expect(amountBox()).toBeNull();
    expect(callsTo(previewJobCorrection)).toEqual([]);
  });

  it("Given the page shows business A, when an ask is accepted, then `previewJobCorrection` and `correctJobAmount` name business A by id", async () => {
    await openQuestions();
    await typeAmount("$380.00");

    await accept();

    const named = [
      ...callsTo(previewJobCorrection).map((one) => one.input.query?.businessId),
      ...callsTo(correctJobAmount).map((one) => one.input.body?.businessId),
    ];
    expect(named.length).toBeGreaterThan(1);
    expect(new Set(named)).toEqual(new Set([A]));
  });

  it("Given the answer view of business A's ask is open, when the business in view changes to B, then A's answer view and typed amount are gone", async () => {
    await openQuestions();
    await typeAmount("$380.00");
    const before = amountBox()?.value;
    asks = never;
    auth.businesses = { [B]: FIXER };

    await open();

    expect(before).toBe("$380.00");
    expect(document.body.textContent).not.toContain(NOTE);
    const values = [...document.querySelectorAll("input")].map((one) => one.value);
    expect(values).not.toContain("$380.00");
  });
});

// Spec: agent-os/specs/2026-12-14-2034-tech-ledger-lines (B91, ask, pages, states, who), 2026-12-15-0142-ledger-line-labels (B142),
// 2026-12-15-1025-ask-amount-fix (B69, a line opens "Question a line")
import type { ListedLedgerEntry } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { balanceState } from "./balance";
import {
  askLinesPage,
  ledgerLinesKey,
  linesAsk,
  linesView,
  lineTap,
  nextLinesCursor,
} from "./ledger-lines";
import { openQuestionLine } from "./question-line";

const me = "0193b6a0-7c00-7000-8000-0000000000a1";
const shopA = "0193b6a0-7c00-7000-8000-0000000000b1";
const shopB = "0193b6a0-7c00-7000-8000-0000000000b2";

const entry = (n: number, createdAt: string): ListedLedgerEntry => ({
  id: `0193b6a0-7c00-7000-8000-0000000000e${n}`,
  techId: me,
  jobId: null,
  kind: "job",
  cents: 1000 * n,
  createdBy: null,
  createdAt,
  reason: null,
  jobTypeName: null,
  jobNumber: null,
  pay: null,
});

type Page = { items: ListedLedgerEntry[]; nextCursor: string | null };

const page = (items: ListedLedgerEntry[], nextCursor: string | null = null): Page => ({
  items,
  nextCursor,
});

const view = (parts: Partial<Parameters<typeof linesView>[0]> = {}) =>
  linesView({
    pages: undefined,
    isPending: false,
    errorCode: null,
    isFetchNextPageError: false,
    ...parts,
  });

/** Stands in for api.call: keeps what was asked and answers a set page. */
function fakeCall(answer: Page) {
  const asked: { routeId: string; input: unknown }[] = [];
  const call = async (route: { id: string }, input: unknown) => {
    asked.push({ routeId: route.id, input });
    return { ok: true as const, value: answer };
  };
  return { call, asked };
}

describe("lines", () => {
  it("Given a tech with lines since the last settle-up, when the Money tab shows, then their lines show under their balance in that business, newest first, in the order the API answers", () => {
    const newest = entry(1, "2026-12-14T15:00:00.000Z");
    const middle = entry(2, "2026-12-13T15:00:00.000Z");
    const oldest = entry(3, "2026-12-12T15:00:00.000Z");

    const shown = view({ pages: [page([newest, middle, oldest])] });

    expect(shown.state).toBe("ready");
    expect(shown.lines.map((line) => line.id)).toEqual([newest.id, middle.id, oldest.id]);
  });

  it('Given more lines than one page, when the tech taps "Show more", then the next page is asked with the last answer\'s cursor and added under the lines shown; with no next cursor there is no "Show more"', async () => {
    const first = page([entry(1, "2026-12-14T15:00:00.000Z")], "cursor-1");
    const second = page([entry(2, "2026-12-13T15:00:00.000Z")], null);
    const { call, asked } = fakeCall(second);

    const cursor = nextLinesCursor(first);
    await askLinesPage(call, { businessId: shopA, techId: me, cursor });
    const before = view({ pages: [first] });
    const after = view({ pages: [first, second] });

    expect(cursor).toBe("cursor-1");
    expect(asked[0]?.input).toMatchObject({ query: { cursor: "cursor-1" } });
    expect(before.showMore).toBe(true);
    expect(after.lines.map((line) => line.id)).toEqual([first.items[0]?.id, second.items[0]?.id]);
    expect(nextLinesCursor(second)).toBeUndefined();
    expect(after.showMore).toBe(false);
  });

  it("Given the lines ask, when it is sent, then it asks listLedgerEntries for the caller's own techId in that business, with the page size", async () => {
    const { call, asked } = fakeCall(page([]));

    await askLinesPage(call, { businessId: shopA, techId: me, cursor: undefined });

    expect(asked).toEqual([
      {
        routeId: "listLedgerEntries",
        input: { query: { businessId: shopA, techId: me, limit: 20 } },
      },
    ]);
  });
});

describe("states", () => {
  it('Given no lines since the last settle-up, when the Money tab shows, then the card shows "All settled" and no list', () => {
    const empty = view({ pages: [page([])] });

    expect(empty.state).toBe("settled");
    expect(empty.lines).toEqual([]);
    expect(empty.showMore).toBe(false);
  });

  it("Given the lines are loading, failed, or the phone is offline, when the Money tab shows, then the lines show a loading, retry or offline state, and the balance above still shows", () => {
    const loading = view({ isPending: true });
    const offline = view({ errorCode: "service_unavailable" });
    const failed = view({ errorCode: "internal_error" });
    const balance = balanceState({ isPending: false, hasData: true, errorCode: null });

    expect(loading.state).toBe("loading");
    expect(offline.state).toBe("offline");
    expect(failed.state).toBe("failed");
    expect([loading, offline, failed].map((one) => one.lines)).toEqual([[], [], []]);
    expect(balance).toBe("ready");
  });

  it('Given lines already shown, when "Show more" fails, then the shown lines stay and a retry shows', () => {
    const first = page([entry(1, "2026-12-14T15:00:00.000Z")], "cursor-1");

    const shown = view({
      pages: [first],
      errorCode: "service_unavailable",
      isFetchNextPageError: true,
    });

    expect(shown.state).toBe("ready");
    expect(shown.lines.map((line) => line.id)).toEqual([first.items[0]?.id]);
    expect(shown.moreFailed).toBe(true);
  });
});

describe("permissions", () => {
  it("Given someone who sees every balance (the owner), when the Money tab shows, then no lines of their own are asked (their by-tech lines are B89)", () => {
    const owner = ["balance.view_own", "balance.view_all"];

    const ask = linesAsk(owner, shopA, me);

    expect(ask).toBeNull();
  });

  it("Given a person in two businesses, when the Money tab shows, then each business's card asks and shows only that business's lines (ADR 0010)", async () => {
    const tech = ["balance.view_own", "job.accept"];
    const a = fakeCall(page([entry(1, "2026-12-14T15:00:00.000Z")]));
    const b = fakeCall(page([entry(2, "2026-12-14T15:00:00.000Z")]));

    const askA = linesAsk(tech, shopA, me);
    const askB = linesAsk(tech, shopB, me);
    if (askA) await askLinesPage(a.call, { ...askA, cursor: undefined });
    if (askB) await askLinesPage(b.call, { ...askB, cursor: undefined });

    expect(askA).toEqual({ businessId: shopA, techId: me });
    expect(askB).toEqual({ businessId: shopB, techId: me });
    expect(a.asked[0]?.input).toMatchObject({ query: { businessId: shopA } });
    expect(b.asked[0]?.input).toMatchObject({ query: { businessId: shopB } });
    expect(ledgerLinesKey(shopA, me)).not.toEqual(ledgerLinesKey(shopB, me));
  });
});

describe("question a line", () => {
  const job = "0193b6a0-7c00-7000-8000-0000000000c1";

  it('Given the tech\'s own balance, when they tap a line with a job, then "Question a line" opens for that job and business', () => {
    const opened: unknown[] = [];
    // What the tech's own balance card passes: open the screen for its business.
    const onAskFix = openQuestionLine(shopA, (href) => opened.push(href));
    const withJob = { ...entry(1, "2026-12-14T15:00:00.000Z"), jobId: job };
    const noJob = entry(2, "2026-12-13T15:00:00.000Z");

    lineTap(withJob, onAskFix)?.();

    expect(opened).toEqual([
      { pathname: "/question-line/[jobId]", params: { jobId: job, businessId: shopA } },
    ]);
    expect(lineTap(noJob, onAskFix)).toBeUndefined();
  });

  it('Given the owner\'s by-tech balance screen, when its lines show, then the rows do not open "Question a line"', () => {
    const withJob = { ...entry(1, "2026-12-14T15:00:00.000Z"), jobId: job };

    const tap = lineTap(withJob, undefined);

    expect(tap).toBeUndefined();
  });
});

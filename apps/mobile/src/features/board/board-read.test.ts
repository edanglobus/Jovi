// Spec: agent-os/specs/2026-12-24-0040-phone-today-v4 (B352): when the board is asked, and what stays
// after a refusal.
//
// Assumed door (`./board-read`): boardOptions(api, businessId, { focused, appActive, businesses }) gives
// the query options of one board. A 403 or 404 is an answer, `{ refused: code }`, never an error: TanStack
// Query keeps the last good data under an error, so the names would come back.
import { environmentManager, QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  board,
  fakeApi,
  noAnswer,
  ok,
  refused,
  roles,
  sarahs,
  TECH,
} from "../../../test/board.fake";
import { getStartedOptions } from "./get-started";

const load = () => import("./board-read");
const wait = (ms = 5) => vi.advanceTimersByTimeAsync(ms);
const front = { focused: true, appActive: true };

let client: QueryClient;
beforeEach(() => {
  vi.useFakeTimers();
  // TanStack Query sets no timers in node, which it takes for a server.
  environmentManager.setIsServer(() => false);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(() => {
  client.clear();
  vi.useRealTimers();
});

/** Today with one board open. */
async function open(businesses = roles(), view = front) {
  const { boardOptions } = await load();
  const fake = fakeApi(ok(board({ openNow: [sarahs] })));
  const options = (now: typeof front) => boardOptions(fake.api, A, { ...now, businesses });
  const observer = new QueryObserver(client, options(view));
  observer.subscribe(() => undefined);
  await wait();
  return {
    fake,
    held: () => JSON.stringify(observer.getCurrentResult().data ?? null),
    refetch: () => observer.refetch(),
    move: async (change: Partial<typeof front>) => {
      observer.setOptions(options({ ...front, ...change }));
      await wait();
    },
  };
}

describe("the board's read", () => {
  it.each([{ focused: false }, { appActive: false }])(
    "Given Today or the app comes to the front, then the board is read at once; in the background nothing is asked (%o)",
    async (away) => {
      const today = await open(roles(), { ...front, ...away });
      await wait(60_000);
      const inBackground = today.fake.asked.length;

      await today.move(front);

      expect(inBackground).toBe(0);
      expect(today.fake.asked).toEqual(["getBoard"]);
    },
  );

  it.each([
    ["403", "permission_denied", 403],
    ["404", "not_found", 404],
    ["403", "no_business", 403],
  ] as const)(
    "Given the board answers %s after it showed, then its names leave the screen and don't come back when the next read gets no answer; the board stops asking",
    async (_, code, status) => {
      const today = await open();
      const before = today.held();
      today.fake.answer = refused(code, status);
      await wait(4_100);
      const after = today.held();
      const asked = today.fake.asked.length;
      await wait(60_000);
      const askedLater = today.fake.asked.length;
      today.fake.answer = noAnswer;

      await today.refetch();

      expect(before).toContain("Sarah Miller");
      expect(after).not.toContain("Sarah Miller");
      expect(askedLater).toBe(asked);
      expect(today.held()).not.toContain("Sarah Miller");
    },
  );

  it("Given a tech, then `getBoard` and `getGetStarted` are never asked and nothing of another tech shows", async () => {
    const businesses = roles(TECH);
    const today = await open(businesses);
    const started = new QueryObserver(
      client,
      getStartedOptions(today.fake.api, A, { ...front, businesses }),
    );
    started.subscribe(() => undefined);

    await wait(60_000);

    expect(today.fake.asked).toEqual([]);
    expect(today.held()).toBe("null");
  });
});

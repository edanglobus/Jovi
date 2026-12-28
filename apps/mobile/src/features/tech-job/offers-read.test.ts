// Spec: agent-os/specs/2026-12-24-0040-phone-today-v4 (B352): when Today asks for the offers, and what stays
// after a refusal.
//
// Assumed door (`./offers-read`): offersOptions(api, userId, { focused, appActive }) gives query options over
// `listMyOffers`; data is `{ offers }`, or `{ refused: code }` after a 403 or 404 (never an error, as the board).
import type { ApiClient, ApiResult } from "@jovi/shared";
import { environmentManager, QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ANN, DAN, offer } from "../../../test/today.fake";

const load = () => import("./offers-read");
const wait = (ms = 5) => vi.advanceTimersByTimeAsync(ms);
const front = { focused: true, appActive: true };
const failed = (code: string, status?: number): ApiResult<unknown> => ({
  ok: false,
  ...(status === undefined ? {} : { status }),
  error: { code, message: code },
});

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

async function openToday(view = front) {
  const { offersOptions } = await load();
  const asked: string[] = [];
  const world = { answer: { ok: true, value: { offers: [offer("c1")] } } as ApiResult<unknown> };
  const api = {
    call: (async (route: { id: string }) => {
      asked.push(route.id);
      return world.answer;
    }) as unknown as ApiClient["call"],
  };
  const observer = new QueryObserver(client, offersOptions(api, ANN, view));
  observer.subscribe(() => undefined);
  await wait();
  return {
    asked,
    world,
    held: () => JSON.stringify(observer.getCurrentResult().data ?? null),
    refetch: () => observer.refetch(),
    move: async (change: Partial<typeof front>) => {
      observer.setOptions(offersOptions(api, ANN, { ...front, ...change }));
      await wait();
    },
  };
}

describe("the offers' read", () => {
  it.each([{ focused: false }, { appActive: false }])(
    "Given Today or the app comes to the front, then the offers are read at once, then every 15 s; in the background nothing is asked (%o)",
    async (away) => {
      const today = await openToday({ ...front, ...away });
      await wait(60_000);
      const inBackground = today.asked.length;

      await today.move(front);
      const atOnce = [...today.asked];
      await wait(15_000);

      expect(inBackground).toBe(0);
      expect(atOnce).toEqual(["listMyOffers"]);
      expect(today.asked).toHaveLength(2);
    },
  );

  it("Given an answer on the offer page, when Today is in front again, then the card is off Today", async () => {
    const today = await openToday();
    await today.move({ focused: false });
    const before = today.held();
    today.world.answer = { ok: true, value: { offers: [] } };

    await today.move(front);

    expect(before).toContain("Round Rock");
    expect(today.held()).not.toContain("Round Rock");
  });

  it.each([
    ["403", "permission_denied", 403],
    ["404", "not_found", 404],
  ] as const)(
    "Given the offers answer %s after they showed, then they leave the screen and don't come back when the next read gets no answer",
    async (_, code, status) => {
      const today = await openToday();
      const before = today.held();
      today.world.answer = failed(code, status);
      await today.refetch();
      const after = today.held();
      today.world.answer = failed("service_unavailable");

      await today.refetch();

      expect(before).toContain("Round Rock");
      expect(after).not.toContain("Round Rock");
      expect(today.held()).not.toContain("Round Rock");
    },
  );

  it("Given the person signs out, then the next person's read holds none of their offers", async () => {
    const { offersOptions } = await load();
    const api = { call: (() => undefined) as unknown as ApiClient["call"] };

    const keys = [ANN, DAN].map((userId) => offersOptions(api, userId, front).queryKey);

    expect(keys[0]).not.toEqual(keys[1]);
  });
});

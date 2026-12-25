// Spec: agent-os/specs/2026-12-24-1100-web-no-business (B566), "The page's query client". In happy-dom,
// not in node: with no window TanStack Query never tries again. No network: the reads are fakes.
import { valueOrThrow } from "@jovi/shared";
import { InfiniteQueryObserver, type QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryClient } from "./query-client";
import { followSessionRun } from "./session-end";

const session = vi.hoisted(() => ({ end: () => undefined as void }));
vi.mock("./features/auth", () => ({
  getWebAuth: () => ({
    logOutCard: {},
    sessionRun: {
      onEnd: (tell: () => void) => {
        session.end = tell;
      },
    },
  }),
  LogOutCard: () => null,
}));
vi.mock("./features/new-job", () => ({ clearDrafts: () => undefined }));

const REFUSALS = ["not_found", "permission_denied", "no_business"];
/** Longer than the 3 more tries of a 500 (1, 2 and 4 s). */
const TRIES_MS = 8_000;
const MARIA = { name: "Maria Lopez" };

const fail = (code: string): never =>
  valueOrThrow<never>({ ok: false, status: 500, error: { code, message: "No", details: [] } });

let client: QueryClient;
let stops: (() => void)[];

/** A read on screen; `answer` is what the API gives, until a test sets another. */
function readOn(onClient: QueryClient, key: string, first: () => unknown = () => MARIA) {
  const read = { answer: first, asks: 0 };
  const observer = new QueryObserver(onClient, {
    queryKey: [key],
    queryFn: async () => {
      read.asks += 1;
      return read.answer();
    },
  });
  stops.push(observer.subscribe(() => undefined));
  return Object.assign(read, { now: () => observer.getCurrentResult() });
}
const settle = () => vi.advanceTimersByTimeAsync(TRIES_MS);
async function askAgain(onClient = client) {
  void onClient.invalidateQueries();
  await settle();
}

beforeEach(() => {
  vi.useFakeTimers();
  stops = [];
  client = createQueryClient();
});
afterEach(() => {
  for (const stop of stops) stop();
  client.clear();
  vi.useRealTimers();
});

describe("the page's query client", () => {
  it.each(REFUSALS)(
    "Given a read that showed data, when it is refused, then its data is gone and the error stays (%s)",
    async (code) => {
      const read = readOn(client, "customer");
      await settle();
      const before = read.now().data;
      read.answer = () => fail(code);

      await askAgain();

      expect(before).toEqual(MARIA);
      expect(read.now().data).toBeUndefined();
      expect(read.now().error).toMatchObject({ code });
    },
  );

  it.each(REFUSALS)(
    "Given a refused read (%s), when the next try gets a 500 or no answer, then no data shows",
    async (code) => {
      for (const next of ["internal_error", "service_unavailable"]) {
        const read = readOn(client, next);
        await settle();
        const before = read.now().data;
        read.answer = () => fail(code);
        await askAgain();
        read.answer = () => fail(next);

        await askAgain();

        expect(before).toEqual(MARIA);
        expect(read.now().data, next).toBeUndefined();
        expect(read.now().error, next).toMatchObject({ code: next });
      }
    },
  );

  it.each(REFUSALS)(
    "Given a list by pages, when the next page is refused (%s), then the pages before go too, and Try again starts at page one",
    async (code) => {
      const asked: number[] = [];
      let isRefused = true;
      const list = new InfiniteQueryObserver(client, {
        queryKey: ["list"],
        queryFn: async ({ pageParam }) => {
          asked.push(pageParam);
          return pageParam > 1 && isRefused ? fail(code) : `page ${pageParam}`;
        },
        initialPageParam: 1,
        getNextPageParam: (_last, _all, at) => at + 1,
      });
      stops.push(list.subscribe(() => undefined));
      await settle();
      const before = list.getCurrentResult().data?.pages;

      void list.fetchNextPage();
      await settle();
      const refused = list.getCurrentResult().data;
      isRefused = false;
      asked.length = 0;
      void list.refetch();
      await settle();

      expect(before).toEqual(["page 1"]);
      expect(refused).toBeUndefined();
      expect(asked).toEqual([1]);
      expect(list.getCurrentResult().data?.pages).toEqual(["page 1"]);
    },
  );

  // A guard: it holds today.
  it("Given a read that showed data, when it gets a 500, then the data stays (guard)", async () => {
    const read = readOn(client, "customer");
    await settle();
    read.answer = () => fail("internal_error");

    await askAgain();

    expect(read.now().data).toEqual(MARIA);
    expect(read.now().error).toMatchObject({ code: "internal_error" });
  });

  it("Given a refusal, then the read is asked once; given a 500, then 3 more times", async () => {
    const asks = Object.fromEntries(
      [...REFUSALS, "internal_error"].map((code) => [code, readOn(client, code, () => fail(code))]),
    );

    await settle();

    expect(
      Object.fromEntries(Object.entries(asks).map(([code, read]) => [code, read.asks])),
    ).toEqual({ not_found: 1, permission_denied: 1, no_business: 1, internal_error: 4 });
  });

  it.each(REFUSALS)(
    "Given one read is refused (%s), then another read's data stays",
    async (code) => {
      const refused = readOn(client, "refused");
      const other = readOn(client, "other", () => "Kept");
      await settle();
      refused.answer = () => fail(code);

      await askAgain();

      expect(refused.now().data).toBeUndefined();
      expect(other.now().data).toBe("Kept");
    },
  );

  it.each(REFUSALS)(
    "Given a refused read (%s), when it is answered again, then its data shows",
    async (code) => {
      const read = readOn(client, "customer");
      await settle();
      read.answer = () => fail(code);
      await askAgain();
      const refused = read.now().data;
      read.answer = () => "Tom Becker";

      await askAgain();

      expect(refused).toBeUndefined();
      expect(read.now()).toMatchObject({ data: "Tom Becker", error: null });
    },
  );

  it.each(REFUSALS)(
    "Given a session ended, then the new client has the same rule (%s)",
    async (code) => {
      const page = followSessionRun();
      const first = page.client();
      session.end();
      const next = page.client();
      const read = readOn(next, "customer");
      await settle();
      read.answer = () => fail(code);
      read.asks = 0;

      await askAgain(next);

      expect(next).not.toBe(first);
      expect(read.asks).toBe(1);
      expect(read.now().data).toBeUndefined();
    },
  );
});

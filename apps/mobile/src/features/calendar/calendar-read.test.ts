// Spec: agent-os/specs/2026-12-24-0040-phone-calendar-v4 (B506): one read per business and week, a refusal and
// the states, through a real query.
//
// Assumed door (`./calendar-read`):
//   weekQuery(api, { businessId, from })   the options of the query; businessId null: nobody to ask for
//   its data: { kind: "week", week } or { kind: "refused", code }
//   calendarState({ isAllowed, isPending, answer, errorCode })
//     "loading" | "failed" | "offline" | "refused" | "stale" | "ready"
//   stateWords(state)   { title, body, tryAgain }, or null when there is nothing to say
//   pageParts(state)    which of "businesses", "strip", "techs", "day" the page has
import type { ApiClient } from "@jovi/shared";
import { codeOf } from "@jovi/shared";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { calendarKey } from "./calendar";
import { calendarState, pageParts, stateWords, weekQuery } from "./calendar-read";
import { A, B, TODAY, week } from "./fake-week";

const good = { ok: true, value: week() };
const failure = (code: string) => ({ ok: false, error: { code, message: "" } });
const NO_ANSWER = failure("service_unavailable");

type Ask = { businessId: string | null; from: string };

/** A screen that reads: each `read` is one time it comes to the front. */
function screen(answers: unknown[], ask: Ask = { businessId: A, from: TODAY }) {
  const waiting = [...answers];
  const asked: unknown[] = [];
  const api = {
    call: async (_route: unknown, input: { query: unknown }) => {
      asked.push(input.query);
      return waiting.shift();
    },
  } as unknown as Pick<ApiClient, "call">;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const observer = new QueryObserver(client, weekQuery(api, ask));
  return {
    asked,
    read: () => observer.refetch(),
    show: (next: Ask) => observer.setOptions(weekQuery(api, next)),
    subscribe: () => observer.subscribe(() => undefined),
    now: () => {
      const { data, error, isPending } = observer.getCurrentResult();
      const state = calendarState({
        isAllowed: true,
        isPending,
        answer: data,
        errorCode: codeOf(error),
      });
      return { state, held: JSON.stringify(data ?? null) };
    },
  };
}

async function readAll(answers: unknown[]) {
  const page = screen(answers);
  for (const _ of answers) await page.read();
  return page.now();
}

describe("what is asked", () => {
  it("Given a week, then it is asked from its first day, seven days, with canceled jobs", async () => {
    const page = screen([good]);

    await page.read();

    expect(page.asked).toEqual([{ businessId: A, from: TODAY, days: 7, includeCanceled: "true" }]);
  });

  it("Given another day of the week, when it is pressed, then nothing new is asked", async () => {
    const page = screen([good, good]);
    const stop = page.subscribe();
    await page.read();
    const before = page.asked.length;

    // The first of the seven days stays, so the read is the same.
    page.show({ businessId: A, from: TODAY });
    await Promise.resolve();

    expect(page.asked).toHaveLength(before);
    expect(page.now()).toMatchObject({ state: "ready" });
    stop();
  });

  it("Given another week, then it is a read of its own under the business's calendar key", () => {
    const api = {} as Pick<ApiClient, "call">;
    const key = (businessId: string, from: string) => weekQuery(api, { businessId, from }).queryKey;

    expect(key(A, "2026-12-29")).not.toEqual(key(A, TODAY));
    // Another feature that changes a job reads every week again by this prefix (B250).
    expect(key(A, TODAY).slice(0, 2)).toEqual(calendarKey(A));
    expect(key(B, TODAY).slice(0, 2)).toEqual(calendarKey(B));
  });

  it("Given another business is picked, then that business's week is read, and the last one's names don't show meanwhile", async () => {
    const page = screen([good, good]);
    await page.read();

    page.show({ businessId: B, from: TODAY });
    const meanwhile = page.now();
    await page.read();

    expect(meanwhile).toEqual({ state: "loading", held: "null" });
    expect(page.asked).toMatchObject([
      { businessId: A, from: TODAY },
      { businessId: B, from: TODAY },
    ]);
  });

  it("Given a tech without `job.view_all`, then `/calendar` asks nothing and says there is no access", async () => {
    const page = screen([good], { businessId: null, from: TODAY });
    const stop = page.subscribe();
    await Promise.resolve();

    const state = calendarState({
      isAllowed: false,
      isPending: true,
      answer: undefined,
      errorCode: null,
    });

    expect(page.asked).toEqual([]);
    expect(stateWords(state)).toEqual({
      title: "No access to the calendar",
      body: null,
      tryAgain: false,
    });
    stop();
  });

  it("Given names and addresses, then they leave memory with the screen, and a return reads at once", () => {
    const options = weekQuery({} as Pick<ApiClient, "call">, { businessId: A, from: TODAY });

    expect(options).toMatchObject({ gcTime: 0, staleTime: 0 });
  });
});

describe("states", () => {
  it("Given the first read, a failed one or no internet, then the strip stays and loading, Try again or the offline words show", async () => {
    const loading = screen([]).now().state;
    const failed = (await readAll([failure("internal_error")])).state;
    const offline = (await readAll([NO_ANSWER])).state;

    expect([loading, failed, offline]).toEqual(["loading", "failed", "offline"]);
    expect(stateWords("loading")).toEqual({
      title: "Loading the calendar…",
      body: null,
      tryAgain: false,
    });
    expect(stateWords("failed")).toMatchObject({
      title: "Your calendar didn't load",
      tryAgain: true,
    });
    expect(stateWords("offline")).toMatchObject({ title: "You're offline", tryAgain: true });
    for (const state of ["loading", "failed", "offline"] as const) {
      expect(pageParts(state)).toContain("strip");
      expect(pageParts(state)).not.toContain("day");
    }
  });

  it("Given a held week, when a reload fails, then it stays with a line that it is from before", async () => {
    const { state, held } = await readAll([good, failure("internal_error")]);
    const offline = await readAll([good, NO_ANSWER]);

    expect([state, offline.state]).toEqual(["stale", "stale"]);
    expect(held).toContain("Linda Park");
    expect(stateWords("stale")?.title).toBe(
      "Couldn't refresh. You're seeing the calendar from before.",
    );
    expect(pageParts("stale")).toEqual(pageParts("ready"));
  });

  it("Given a week that was read, then the page has all its parts and nothing to say", async () => {
    const { state } = await readAll([good]);

    expect(state).toBe("ready");
    expect(stateWords("ready")).toBeNull();
    expect([...pageParts("ready")].sort()).toEqual(["businesses", "day", "strip", "techs"]);
  });

  it.each(["permission_denied", "not_found", "no_business"])(
    "Given a read that is refused (%s), then no customer, tech or count stays on screen, also after a next read with no answer",
    async (code) => {
      const refused = await readAll([good, failure(code)]);
      const after = await readAll([good, failure(code), NO_ANSWER]);

      for (const { state, held } of [refused, after]) {
        expect(state).toBe("refused");
        expect(held).not.toMatch(/Linda Park|Carlos/);
      }
      expect(pageParts("refused")).not.toEqual(expect.arrayContaining(["strip"]));
      expect(pageParts("refused")).not.toEqual(expect.arrayContaining(["techs"]));
      expect(pageParts("refused")).not.toEqual(expect.arrayContaining(["day"]));
      expect(stateWords("refused")).toMatchObject({ tryAgain: false });
    },
  );

  it("Given a refused, failed or loading week of one business, then the business chips stay, so another can be picked", () => {
    for (const state of ["refused", "failed", "offline", "loading"] as const) {
      expect(pageParts(state)).toContain("businesses");
    }
  });

  it("Given a refused week, when a later read works, then the week is back", async () => {
    const { state } = await readAll([good, failure("permission_denied"), good]);

    expect(state).toBe("ready");
  });
});

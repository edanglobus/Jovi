// Spec: agent-os/specs/2026-12-23-1646-phone-jobs-v4 (B505), "States": the last line, through a real query.
import type { ApiClient } from "@jovi/shared";
import { InfiniteQueryObserver, QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { jobsPaging, jobsRead, readJobsPage } from "./jobs-read";
import { jobsListState } from "./search";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";

const good = {
  ok: true,
  value: { items: [{ id: "a", customerName: "Linda Park" }], nextCursor: null, totals: [] },
};
const failure = (code: string) => ({ ok: false, error: { code, message: "" } });

/**
 * Reads the list once per answer, as the screen does each time it comes to the front. With
 * `scrolls`, every answer after the first is the next page instead.
 */
async function readAll(answers: unknown[], { scrolls = false } = {}) {
  const waiting = [...answers];
  const api = { call: async () => waiting.shift() } as unknown as Pick<ApiClient, "call">;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const observer = new InfiniteQueryObserver(client, {
    queryKey: ["jobsSearch"],
    queryFn: () => readJobsPage(api, { kind: "own", body: { businessId: BUSINESS } }),
    ...jobsPaging,
    enabled: false,
  });
  for (const [index] of answers.entries()) {
    await (scrolls && index > 0 ? observer.fetchNextPage() : observer.refetch());
  }
  const { data, isPending } = observer.getCurrentResult();
  const read = jobsRead(data?.pages ?? []);
  client.clear();
  return {
    held: JSON.stringify(data ?? null),
    state: jobsListState({ isPending, data: read.own, offline: false, errorCode: read.refused }),
  };
}

describe("a list that was read", () => {
  it.each(["permission_denied", "not_found", "no_business"])(
    "Given a list that was read, when the next read answers %s and the one after gets no answer, then no job is on screen or in memory",
    async (code) => {
      const { state, held } = await readAll([good, failure(code), failure("service_unavailable")]);

      expect(state).toBe("failed");
      expect(held).not.toContain("Linda Park");
    },
  );

  it.each(["permission_denied", "not_found"])(
    "Given a first page that was read, when the next page answers %s, then page one's names leave the screen and memory",
    async (code) => {
      const first = { ...good, value: { ...good.value, nextCursor: "next" } };

      const { state, held } = await readAll([first, failure(code)], { scrolls: true });

      expect(state).toBe("failed");
      expect(held).not.toContain("Linda Park");
    },
  );

  it("Given two pages, when the next page works, then both are kept", async () => {
    const first = { ...good, value: { ...good.value, nextCursor: "next" } };

    const { state, held } = await readAll([first, good], { scrolls: true });

    expect(state).toBe("ready");
    expect(held.match(/Linda Park/g)).toHaveLength(2);
  });

  it("Given a list that was read, when the next read gets no answer, then the list stays", async () => {
    const { state, held } = await readAll([good, failure("service_unavailable")]);

    expect(state).toBe("ready");
    expect(held).toContain("Linda Park");
  });

  it("Given a refused list, when a later read works, then the list is back", async () => {
    const { state } = await readAll([good, failure("permission_denied"), good]);

    expect(state).toBe("ready");
  });
});

// Spec: agent-os/specs/2026-12-19-0200-cheap-reads (B179, jobs drill chip holds job types 5 minutes).
// No network: getApi is a fake. Assumed shape of `api.ts`: jobTypesQuery(businessId) returns
// query options (queryKey, queryFn, staleTime: HELD_READ_MS).
import { HELD_READ_MS } from "@jovi/shared";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => [] as unknown[]);
vi.mock("../../api", () => ({
  getApi: () => ({
    call: async (route: unknown) => {
      calls.push(route);
      return { ok: true, value: { jobTypes: [] } };
    },
  }),
}));

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const MINUTE = 60_000;

beforeEach(() => {
  calls.length = 0;
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe("jobs drill chip job types read", () => {
  it("Given the web read job types less than 5 minutes ago, when the jobs page drill chip opens again, then no call is made", async () => {
    const { jobTypesQuery } = await import("./api");
    const client = new QueryClient();
    await client.fetchQuery(jobTypesQuery(BUSINESS));
    vi.advanceTimersByTime(5 * MINUTE - 1);

    await client.fetchQuery(jobTypesQuery(BUSINESS));

    expect(jobTypesQuery(BUSINESS).staleTime).toBe(HELD_READ_MS);
    expect(calls).toHaveLength(1);
  });

  it("Given the web read job types 5 minutes ago or more, when the jobs page drill chip opens again, then they are read again", async () => {
    const { jobTypesQuery } = await import("./api");
    const client = new QueryClient();
    await client.fetchQuery(jobTypesQuery(BUSINESS));
    vi.advanceTimersByTime(5 * MINUTE);

    await client.fetchQuery(jobTypesQuery(BUSINESS));

    expect(calls).toHaveLength(2);
  });
});

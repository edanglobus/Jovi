// Spec: agent-os/specs/2026-12-19-0200-cheap-reads (B179, New job holds job types 5 minutes)
import { HELD_READ_MS } from "@jovi/shared";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { jobTypesOptions } from "./job-types-read";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const MINUTE = 60_000;

/** Opens New job: asks the query client for the job types, counting real reads. */
function setup() {
  const client = new QueryClient();
  let reads = 0;
  const open = () =>
    client.fetchQuery({
      ...jobTypesOptions(BUSINESS),
      queryFn: async () => {
        reads += 1;
        return [];
      },
    });
  return { open, reads: () => reads };
}

describe("New job job types read", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("Given the phone read job types less than 5 minutes ago, when New job opens again, then the held list is shown and no call is made", async () => {
    const { open, reads } = setup();
    await open();
    vi.advanceTimersByTime(5 * MINUTE - 1);

    await open();

    expect(jobTypesOptions(BUSINESS).staleTime).toBe(HELD_READ_MS);
    expect(reads()).toBe(1);
  });

  it("Given the phone read job types 5 minutes ago or more, when New job opens again, then they are read again", async () => {
    const { open, reads } = setup();
    await open();
    vi.advanceTimersByTime(5 * MINUTE);

    await open();

    expect(reads()).toBe(2);
  });

  it("Given a business, when job types are read, then they are kept under the same key per business", () => {
    expect(jobTypesOptions(BUSINESS).queryKey).toEqual(["jobTypes", BUSINESS]);
  });
});

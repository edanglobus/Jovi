// Spec: agent-os/specs/2026-12-15-1630-job-number-everywhere (acceptance "Stored answers")
import { describe, expect, it } from "vitest";
import type { Query } from "../../../../platform/db";
import { withJobNumber } from "./stored-job-number";

const BIZ = "0193b6a0-7c00-7000-8000-00000000000a";
const KEY = "0193b6a0-7c00-7000-8000-0000000000c1";
const JOB = "0193b6a0-7c00-7000-8000-0000000000e1";

const answering =
  (number: number | null): Query =>
  async <T>() =>
    [{ number }] as T[];

function warnings() {
  const seen: { message: string; fields?: Record<string, unknown> | undefined }[] = [];
  return {
    seen,
    logger: {
      warn: (message: string, fields?: Record<string, unknown>) => seen.push({ message, fields }),
    },
  };
}

describe("stored answers", () => {
  it("Given a stored answer with no number, when it is replayed, then it gets the job's number", async () => {
    const { seen, logger } = warnings();
    const answer = await withJobNumber(answering(1042), logger, BIZ, KEY, { job: { id: JOB } });

    expect(answer).toEqual({ job: { id: JOB, number: 1042 } });
    expect(seen).toEqual([]);
  });

  it("Given a stored answer whose number can't be found, when it is replayed, then a warning with no personal data is logged", async () => {
    const { seen, logger } = warnings();
    const stored = { job: { id: JOB, address: "1 Main St" } };

    const answer = await withJobNumber(answering(null), logger, BIZ, KEY, stored);

    expect(answer).toBe(stored);
    expect(seen).toEqual([
      { message: "stored answer has no job number", fields: { businessId: BIZ } },
    ]);
  });
});

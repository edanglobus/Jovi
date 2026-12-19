// Spec: agent-os/specs/2026-12-19-1430-new-job-business-picker (B80): last used business is kept
// per person on the phone (key jovi.newJob.lastBusiness.<userId>).
import { describe, expect, it } from "vitest";
import { chosenBusinessId } from "./business";
import type { DraftStorage } from "./draft-store";
import { createLastBusinessStore } from "./last-business-store";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";

function memoryStorage(): DraftStorage & { values: Map<string, string> } {
  const values = new Map<string, string>();
  return {
    values,
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, value) => {
      values.set(key, value);
    },
    removeItem: async (key) => {
      values.delete(key);
    },
  };
}

describe("last used business", () => {
  it("Given last used is saved by person X, when person Y signs in on the same phone, then Y's choice does not use X's last used", async () => {
    const storage = memoryStorage();
    await createLastBusinessStore(storage, OLIVE).save(B);

    const forAnn = await createLastBusinessStore(storage, ANN).load();
    const chosen = chosenBusinessId(
      { [A]: ["job.create"], [B]: ["job.create"] },
      { fixed: null, lastUsed: forAnn },
    );

    expect(forAnn).toBeNull();
    expect(chosen).toBe(A);
    expect([...storage.values.keys()]).toEqual([`jovi.newJob.lastBusiness.${OLIVE}`]);
  });
});

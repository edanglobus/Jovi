// Spec: agent-os/specs/2026-12-19-1520-new-job-hook-tests (B293): the wiring useBusinessChoice and
// useNewJob do, as plain functions: last used waited for, sheet pick beats it, row tap reads
// names again, techs follow the business.
import type { BusinessActions } from "@jovi/shared";
import { describe, expect, it, vi } from "vitest";
import { choiceBusinessId, loadLastUsed, pickAndSave, tapBusinessRow } from "./business-choice";
import { freeTechsKey } from "./free-techs-read";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";

const both: BusinessActions = { [A]: ["job.create"], [B]: ["job.create"] };

describe("switching business", () => {
  it("Given a draft typed in A, when the person picks B, then the free techs read is keyed by B (techs are B's), not A", () => {
    const keyA = freeTechsKey(A, JOB);
    const keyB = freeTechsKey(B, JOB);

    expect(keyB).toContain(B);
    expect(keyB).not.toContain(A);
    expect(keyB).not.toEqual(keyA);
  });

  it("Given the person picked B in the sheet, when last used is A, then B is chosen (a sheet pick beats last used)", () => {
    const chosen = choiceBusinessId(both, { fixed: null, lastUsed: A, picked: B });

    expect(chosen).toBe(B);
  });
});

describe("which business is chosen on open", () => {
  it("Given the last used business is still being read, when New job opens, then no business is chosen yet (the form waits)", () => {
    const chosen = choiceBusinessId(both, { fixed: null, lastUsed: undefined, picked: null });

    expect(chosen).toBeNull();
  });

  it("Given the last used read answers B, when New job opens, then B is chosen", async () => {
    const lastUsed = await loadLastUsed({ load: async () => B }, vi.fn());

    expect(choiceBusinessId(both, { fixed: null, lastUsed, picked: null })).toBe(B);
  });

  it("Given the last used read fails, when New job opens, then the first business by id with job.create is chosen", async () => {
    const warn = vi.fn();

    const lastUsed = await loadLastUsed({ load: () => Promise.reject(new Error("locked")) }, warn);

    expect(lastUsed).toBeNull();
    expect(choiceBusinessId(both, { fixed: null, lastUsed, picked: null })).toBe(A);
    expect(warn).toHaveBeenCalledWith("last business read failed", "Error");
  });
});

describe("names not loaded", () => {
  const tapWith = (names: { isError: boolean; data: unknown }) => {
    const refetch = vi.fn(async () => undefined);
    const openSheet = vi.fn();
    tapBusinessRow({ fixed: false, names: { ...names, refetch }, openSheet });
    return { refetch, openSheet };
  };

  it("Given the names read failed, when the row is tapped, then the names are read again (refetch runs) and no sheet opens", () => {
    const { refetch, openSheet } = tapWith({ isError: true, data: undefined });

    expect(refetch).toHaveBeenCalledTimes(1);
    expect(openSheet).not.toHaveBeenCalled();
  });

  it("Given the names are loaded, when the row is tapped, then the sheet opens and nothing is read again", () => {
    const { refetch, openSheet } = tapWith({ isError: false, data: [] });

    expect(openSheet).toHaveBeenCalledTimes(1);
    expect(refetch).not.toHaveBeenCalled();
  });

  it("Given the names read has not answered, when the row is tapped, then nothing happens", () => {
    const { refetch, openSheet } = tapWith({ isError: false, data: undefined });

    expect(refetch).not.toHaveBeenCalled();
    expect(openSheet).not.toHaveBeenCalled();
  });
});

describe("the sheet (N.2)", () => {
  it("Given saving last used fails, when the person taps business B, then B is still chosen and the sheet closes", async () => {
    const warn = vi.fn();

    const next = await pickAndSave({ save: () => Promise.reject(new Error("locked")) }, B, warn);

    expect(next).toEqual({ chosenId: B, sheetOpen: false });
    expect(warn).toHaveBeenCalledWith("last business save failed", "Error");
  });
});

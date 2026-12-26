// Spec: agent-os/specs/2026-12-19-1430-new-job-business-picker (B80): who sees the Business row
// (N.1), which business is chosen on open, the sheet (N.2), switching and names not loaded.
import type { BusinessActions, MyBusiness } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  businessRow,
  chosenBusinessId,
  hasChoice,
  pickBusiness,
  pickerSheet,
  rowTap,
} from "./business";
import { createDraftStore, type DraftStorage } from "./draft-store";
import { emptyDraft } from "./form";
import { jobTypesOptions } from "./job-types-read";
import { createLastBusinessStore } from "./last-business-store";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const C = "0193b6a0-7c00-7000-8000-00000000000c";
const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const JOB_A = "0193b6a0-7c00-7000-8000-0000000000c1";

const both: BusinessActions = { [A]: ["job.create"], [B]: ["job.create", "job.accept"] };
/** As the route answers: by name, then id. A is "Rapid Fix Co.", B "Bright Home Services". */
const names: MyBusiness[] = [
  { id: B, name: "Bright Home Services", owner: false, features: [] },
  { id: A, name: "Rapid Fix Co.", owner: true, features: [] },
];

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

describe("who sees the Business row (N.1)", () => {
  it("Given a token with job.create in one business only, when New job opens, then no Business row shows", () => {
    const businesses: BusinessActions = { [A]: ["job.create"] };

    const row = businessRow({ businesses, chosenId: A, fixed: false, names });

    expect(row).toBeNull();
    expect(hasChoice(businesses)).toBe(false);
  });

  it('Given a token with job.create in A and B, when New job opens, then the Business row shows the chosen business\'s name and "Business for this job"', () => {
    const row = businessRow({ businesses: both, chosenId: B, fixed: false, names });

    expect(row).toEqual({
      name: "Bright Home Services",
      hint: "Business for this job",
      opensSheet: true,
    });
    expect(hasChoice(both)).toBe(true);
  });

  it("Given a token with job.create in A and job.accept only in B, when New job opens, then no Business row shows", () => {
    const businesses: BusinessActions = { [A]: ["job.create"], [B]: ["job.accept"] };

    const row = businessRow({ businesses, chosenId: A, fixed: false, names });

    expect(row).toBeNull();
    expect(hasChoice(businesses)).toBe(false);
  });
});

describe("which business is chosen on open", () => {
  it("Given last used business B still has job.create, when New job opens from Today, then B is chosen", () => {
    const chosen = chosenBusinessId(both, { fixed: null, lastUsed: B });

    expect(chosen).toBe(B);
  });

  it("Given last used business B no longer has job.create (or no last used), when New job opens, then the first business by id with job.create is chosen", () => {
    const businesses: BusinessActions = {
      [C]: ["job.create"],
      [B]: ["job.accept"],
      [A]: ["job.create"],
    };

    const lostIt = chosenBusinessId(businesses, { fixed: null, lastUsed: B });
    const none = chosenBusinessId(businesses, { fixed: null, lastUsed: null });

    expect(lostIt).toBe(A);
    expect(none).toBe(A);
  });

  it("Given New job opens from a calendar slot or customer card in business B, when it shows, then B is chosen whatever was last used, and the row does not open the sheet", () => {
    const chosen = chosenBusinessId(both, { fixed: B, lastUsed: A });

    const row = businessRow({ businesses: both, chosenId: B, fixed: true, names });

    expect(chosen).toBe(B);
    expect(row).toEqual({
      name: "Bright Home Services",
      hint: "Business for this job",
      opensSheet: false,
    });
    expect(rowTap({ fixed: true, names: "ready" })).toBe("nothing");
  });
});

describe("the sheet (N.2)", () => {
  it('Given the row is tapped, when the sheet opens, then it shows "Create this job for", one line per business with job.create in the route\'s order, and a check on the chosen one', () => {
    const businesses: BusinessActions = { ...both, [C]: ["job.accept"] };
    const listed: MyBusiness[] = [
      ...names,
      { id: C, name: "Cool Air", owner: false, features: [] },
    ];

    const tap = rowTap({ fixed: false, names: "ready" });
    const sheet = pickerSheet({ businesses, names: listed, chosenId: A });

    expect(tap).toBe("open_sheet");
    expect(sheet.title).toBe("Create this job for");
    expect(sheet.lines.map(({ id, name, checked }) => ({ id, name, checked }))).toEqual([
      { id: B, name: "Bright Home Services", checked: false },
      { id: A, name: "Rapid Fix Co.", checked: true },
    ]);
  });

  it('Given a business the caller owns, when its line shows, then the subtitle is "You own it"; given one they don\'t own, then "You take jobs here"', () => {
    const sheet = pickerSheet({ businesses: both, names, chosenId: A });

    expect(sheet.lines.map(({ id, subtitle }) => ({ id, subtitle }))).toEqual([
      { id: B, subtitle: "You take jobs here" },
      { id: A, subtitle: "You own it" },
    ]);
  });

  it("Given a business in the token that the route does not list, when the sheet opens, then it is left out", () => {
    const businesses: BusinessActions = { ...both, [C]: ["job.create"] };

    const sheet = pickerSheet({ businesses, names, chosenId: A });

    expect(sheet.lines.map((line) => line.id)).toEqual([B, A]);
  });

  it("Given the sheet is open, when the person taps business B, then the sheet closes, the row shows B, and B is saved as last used for this person", async () => {
    const lastUsed = createLastBusinessStore(memoryStorage(), OLIVE);

    const picked = await pickBusiness(lastUsed, B);

    expect(picked).toEqual({ chosenId: B, sheetOpen: false });
    expect(
      businessRow({ businesses: both, chosenId: picked.chosenId, fixed: false, names })?.name,
    ).toBe("Bright Home Services");
    expect(await lastUsed.load()).toBe(B);
  });
});

describe("switching business", () => {
  it("Given a draft typed in A, when the person picks B, then B's own draft (or a blank form) shows, job types and techs are B's, and A's draft is still there when A is picked again", async () => {
    const storage = memoryStorage();
    const lastUsed = createLastBusinessStore(storage, OLIVE);
    const typedInA = { ...emptyDraft(JOB_A), phone: "5551234567", street: "1 Main St" };
    await createDraftStore(storage, OLIVE, A).save(typedInA);

    const toB = await pickBusiness(lastUsed, B);
    const draftInB = await createDraftStore(storage, OLIVE, toB.chosenId).load();
    const backToA = await pickBusiness(lastUsed, A);
    const draftInA = await createDraftStore(storage, OLIVE, backToA.chosenId).load();

    expect(draftInB).toBeNull();
    expect(jobTypesOptions(toB.chosenId).queryKey).toEqual(["jobTypes", B]);
    expect(draftInA).toEqual(typedInA);
  });
});

describe("names not loaded", () => {
  it('Given the names read has not answered, when New job shows, then the row shows "Business for this job" with no name', () => {
    const row = businessRow({ businesses: both, chosenId: A, fixed: false, names: undefined });

    expect(row).toEqual({ name: null, hint: "Business for this job", opensSheet: true });
  });

  it("Given the names read failed, when the row is tapped, then the names are read again", () => {
    const tap = rowTap({ fixed: false, names: "failed" });

    expect(tap).toBe("read_again");
  });

  it("Given the names read has not answered, when the row is tapped, then nothing happens (no hidden sheet opens later by itself)", () => {
    const tap = rowTap({ fixed: false, names: "loading" });

    expect(tap).toBe("nothing");
  });
});

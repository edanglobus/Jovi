// Spec: agent-os/specs/2026-12-15-0549-who-gets-it (Who gets it on the form, Permissions); choices and
// button words of 2026-12-23-1435-phone-new-job-short (B379), names assumed in when-and-who.test.ts.
// No component runner: these test the logic New job's Who gets it section calls.
import { describe, expect, it } from "vitest";
import { draftOnOpen } from "./assign";
import { createDraftStore, type DraftStorage } from "./draft-store";
import { emptyDraft } from "./form";
import { mainButton, whoLinks, whoOf, whoOptions, withWho } from "./who";

const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OWNER = "0193b6a0-7c00-7000-8000-0000000000a0";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const FIVE_PM = "2026-12-11T22:00:00.000Z";
const can = { canAssign: true, canAccept: true, canList: true };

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

const slot = { businessId: BUSINESS, scheduledAt: FIVE_PM, techId: MIKE, techName: "Mike" };

describe("Who gets it on the form", () => {
  it('Given an owner with `job.assign` and `job.accept`, when New job opens with a new draft, then Who gets it shows All free techs (selected), One tech and Me, and the button reads "Send job to free techs"', () => {
    const draft = draftOnOpen(emptyDraft(JOB), { canAssign: true });

    const options = whoOptions({ draft, can, techs: null });

    expect(options).toEqual([
      { id: "all", label: "All free techs", selected: true },
      { id: "assign", label: "One tech", selected: false },
      { id: "self", label: "Me", selected: false },
    ]);
    expect(mainButton({ draft, can, techs: null }).label).toBe("Send job to free techs");
  });

  it("Given a draft with a tech from a calendar slot, when New job opens, then One tech shows selected and the button has the tech's name; with nobody picked it stays One tech", () => {
    const draft = draftOnOpen(emptyDraft(JOB), { slot, canAssign: true });

    const options = whoOptions({ draft, can, techs: null });
    const nobody = { ...draft, assignTo: null };

    expect(options.find((o) => o.id === "assign")).toEqual({
      id: "assign",
      label: "One tech",
      selected: true,
    });
    expect(mainButton({ draft, can, techs: null }).label).toBe("Assign to Mike");
    expect(whoOf(nobody, can)).toBe("assign");
    expect(whoOptions({ draft: nobody, can, techs: null })).toContainEqual(
      expect.objectContaining({ id: "assign", selected: true }),
    );
  });

  it("Given Pick a few techs is chosen, when the app is closed and opened again, then the draft comes back with Pick a few techs chosen", async () => {
    const storage = memoryStorage();
    const draft = { ...withWho(emptyDraft(JOB), "pick"), street: "1 Main St" };
    await createDraftStore(storage, OWNER, BUSINESS).save(draft);

    const back = await createDraftStore(storage, OWNER, BUSINESS).load();

    expect(back && whoOf(back, can)).toBe("pick");
  });

  it("Given a draft saved before this change, when New job opens, then it loads with One tech if it has a tech, else All free techs", async () => {
    const storage = memoryStorage();
    const store = createDraftStore(storage, OWNER, BUSINESS);
    const old = { ...emptyDraft(JOB), street: "1 Main St" } as Record<string, unknown>;
    delete old.who;
    const saveOld = async (draft: Record<string, unknown>) => {
      storage.values.set(store.key, JSON.stringify({ savedAt: Date.now(), draft }));
      return store.load();
    };

    const withTech = await saveOld({ ...old, assignTo: { id: MIKE, name: "Mike" } });
    const withoutTech = await saveOld(old);

    expect(withTech && whoOf(withTech, can)).toBe("assign");
    expect(withoutTech && whoOf(withoutTech, can)).toBe("all");
  });
});

describe("Permissions", () => {
  it('Given a person with `job.create` but without `job.assign`, when New job opens, then no Who gets it shows, the button reads "Create job"', () => {
    const draft = emptyDraft(JOB);

    const view = { draft, can: { ...can, canAssign: false }, techs: null };

    expect(whoOptions(view)).toEqual([]);
    expect(mainButton(view).label).toBe("Create job");
  });

  it("Given an owner with `job.assign` but without `job.accept` there, when New job opens, then Me is not shown", () => {
    const draft = emptyDraft(JOB);

    const view = { draft, can: { ...can, canAccept: false }, techs: null };

    expect(whoOptions(view).map((o) => o.id)).toEqual(["all", "assign"]);
    expect(whoLinks(view).map((o) => o.id)).toEqual(["pick", "none"]);
  });
});

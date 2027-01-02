// Specs: agent-os/specs/2026-12-15-0549-who-gets-it (Who gets it on the form, Permissions); choices and
// words of 2026-12-27-1120-new-job-any-order (B858).
// No component runner: these test the logic New job's Who gets it section calls.
import { describe, expect, it } from "vitest";
import { draftOnOpen } from "./assign";
import { createDraftStore, type DraftStorage } from "./draft-store";
import { emptyDraft } from "./form";
import { mainButton, sendingLabel, whoCard, whoOf, withPicked, withWho } from "./who";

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
  it('Given an owner with `job.assign` and `job.accept`, when New job opens with a new draft, then Everyone free is picked over Me and Decide later, and the button reads "Send to free techs"', () => {
    const draft = draftOnOpen(emptyDraft(JOB), { canAssign: true });

    const card = whoCard({ draft, can, techs: null }, false);

    expect(card?.everyone).toMatchObject({ title: "Everyone free", picked: true });
    expect(card?.others).toEqual([
      { value: "self", label: "I'll do it", picked: false },
      { value: "none", label: "Decide later", picked: false },
    ]);
    expect(mainButton({ draft, can, techs: null }).label).toBe("Send to free techs");
  });

  it("Given a draft with a tech from a calendar slot, when New job opens, then their row is picked and the button has their name; with nobody picked it is Everyone free", () => {
    const draft = draftOnOpen(emptyDraft(JOB), { slot, canAssign: true });

    const card = whoCard({ draft, can, techs: null }, false);
    const nobody = { ...draft, assignTo: null };

    expect(card?.rows).toEqual([
      {
        tech: { id: MIKE, name: "Mike" },
        short: "Mike",
        line: null,
        state: "unknown",
        picked: true,
      },
    ]);
    expect(card?.everyone?.picked).toBe(false);
    expect(mainButton({ draft, can, techs: null }).label).toBe("Send to Mike");
    expect(whoOf(nobody, can)).toBe("all");
  });

  it("Given two techs are picked, when the app is closed and opened again, then both are still picked; a draft from before with Pick a few techs opens as Everyone free", async () => {
    const storage = memoryStorage();
    const two = [
      { id: MIKE, name: "Mike" },
      { id: OWNER, name: "Dani" },
    ];
    const store = createDraftStore(storage, OWNER, BUSINESS);
    await store.save({ ...withPicked(emptyDraft(JOB), two), street: "1 Main St" });

    const back = await store.load();
    await store.save({ ...withWho(emptyDraft(JOB), "pick"), street: "1 Main St" });
    const old = await store.load();

    expect(back).toMatchObject({ who: "pick", offerTo: two });
    expect(old && whoOf(old, can)).toBe("all");
  });

  it("Given a draft saved before this change, when New job opens, then it loads with its tech picked, else as Everyone free", async () => {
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

    expect(whoCard(view, false)).toBeNull();
    expect(mainButton(view).label).toBe("Create job");
  });

  it("Given the job is on its way, then the button says to whom (B958)", () => {
    const draft = emptyDraft(JOB);
    const picked = (...names: string[]) =>
      sendingLabel({
        draft: withPicked(
          draft,
          names.map((name, index) => ({ id: `${MIKE.slice(0, -1)}${index}`, name })),
        ),
        can,
        techs: null,
      });

    expect(picked("Mike")).toBe("Sending to Mike");
    expect(picked("Mike", "Dana", "Chris")).toBe("Sending to 3 techs");
    expect(sendingLabel({ draft, can, techs: null })).toBe("Sending");
    expect(sendingLabel({ draft: withWho(draft, "none"), can, techs: null })).toBe("Creating");
  });

  it("Given an owner with `job.assign` but without `job.accept` there, when New job opens, then Me is not shown", () => {
    const draft = emptyDraft(JOB);

    const view = { draft, can: { ...can, canAccept: false }, techs: null };

    expect(whoCard(view, false)?.others.map(({ value }) => value)).toEqual(["none"]);
  });
});

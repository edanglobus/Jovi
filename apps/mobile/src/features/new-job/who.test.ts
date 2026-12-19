// Spec: agent-os/specs/2026-12-15-0549-who-gets-it (Who gets it on the form, Permissions).
// No component runner: these test the logic New job's Who gets it section calls.
import { describe, expect, it } from "vitest";
import { clearTech, draftOnOpen } from "./assign";
import { createDraftStore, type DraftStorage } from "./draft-store";
import { emptyDraft } from "./form";
import { sendButtonLabel, whoOf, whoOptions, withWho } from "./who";

const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OWNER = "0193b6a0-7c00-7000-8000-0000000000a0";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const FIVE_PM = "2026-12-11T22:00:00.000Z";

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
  it('Given an owner with `job.assign` and `job.accept`, when New job opens with a new draft, then Who gets it shows Send to all (selected), Pick techs and I\'ll take it, and the button reads "Send job"', () => {
    const draft = draftOnOpen(emptyDraft(JOB), { canAssign: true });

    const options = whoOptions({ draft, canAssign: true, canAccept: true });

    expect(options).toEqual([
      { id: "all", selected: true },
      { id: "pick", selected: false },
      { id: "self", selected: false },
    ]);
    expect(sendButtonLabel({ canAssign: true, who: whoOf(draft) })).toBe("Send job");
  });

  it("Given a draft with a tech from a calendar slot, when New job opens, then Assign directly shows selected with the tech's name; its X selects Send to all", () => {
    const draft = draftOnOpen(emptyDraft(JOB), { slot, canAssign: true });

    const options = whoOptions({ draft, canAssign: true, canAccept: true });
    const afterX = clearTech(draft);

    expect(options.find((o) => o.id === "assign")).toEqual({
      id: "assign",
      selected: true,
      name: "Mike",
    });
    expect(whoOf(afterX)).toBe("all");
    expect(whoOptions({ draft: afterX, canAssign: true, canAccept: true })).not.toContainEqual(
      expect.objectContaining({ id: "assign" }),
    );
  });

  it("Given Pick techs is chosen, when the app is closed and opened again, then the draft comes back with Pick techs chosen", async () => {
    const storage = memoryStorage();
    const draft = { ...withWho(emptyDraft(JOB), "pick"), street: "1 Main St" };
    await createDraftStore(storage, OWNER, BUSINESS).save(draft);

    const back = await createDraftStore(storage, OWNER, BUSINESS).load();

    expect(back && whoOf(back)).toBe("pick");
  });

  it("Given a draft saved before this change, when New job opens, then it loads with Assign directly if it has a tech, else Send to all", async () => {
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

    expect(withTech && whoOf(withTech)).toBe("assign");
    expect(withoutTech && whoOf(withoutTech)).toBe("all");
  });
});

describe("Permissions", () => {
  it('Given a person with `job.create` but without `job.assign`, when New job opens, then no Who gets it shows, the button reads "Create job"', () => {
    const draft = emptyDraft(JOB);

    const options = whoOptions({ draft, canAssign: false, canAccept: true });

    expect(options).toEqual([]);
    expect(sendButtonLabel({ canAssign: false, who: whoOf(draft) })).toBe("Create job");
  });

  it("Given an owner with `job.assign` but without `job.accept` there, when New job opens, then I'll take it is not shown", () => {
    const draft = emptyDraft(JOB);

    const options = whoOptions({ draft, canAssign: true, canAccept: false });

    expect(options.map((o) => o.id)).toEqual(["all", "pick"]);
  });
});

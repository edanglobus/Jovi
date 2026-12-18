// Spec: agent-os/specs/2026-12-18-0900-web-new-job-drawer (F1 draft): the draft lives in the
// tab's sessionStorage, one per business.
import { describe, expect, it } from "vitest";
import { clearDraft, readDraft, saveDraft } from "./draft-store";
import { emptyDraft } from "./form";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000f1";

function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => void items.delete(key),
    setItem: (key, value) => void items.set(key, value),
  };
}

describe("New job draft in the tab", () => {
  it("Given a typed draft, when it is saved and read again, then it shows as it was, only in its business", () => {
    const tab = memoryStorage();
    const draft = { ...emptyDraft(JOB), phone: "7185550142", address: "412 7th Ave" };

    const saved = saveDraft(tab, A, draft);

    expect(saved).toBe(true);
    expect(readDraft(tab, A)).toEqual(draft);
    expect(readDraft(tab, B)).toBeNull();
  });

  it("Given a saved draft, when the job is created, then the draft is gone", () => {
    const tab = memoryStorage();
    saveDraft(tab, A, { ...emptyDraft(JOB), phone: "7185550142" });

    clearDraft(tab, A);

    expect(readDraft(tab, A)).toBeNull();
  });

  it("Given broken data in the tab, when the draft is read, then none comes back", () => {
    const tab = memoryStorage();
    tab.setItem(`jovi.newJob.${A}`, "{not json");

    expect(readDraft(tab, A)).toBeNull();
  });

  it("Given storage that refuses writes, when the draft is saved, then it says so instead of throwing", () => {
    const tab = {
      ...memoryStorage(),
      setItem: () => {
        throw new Error("full");
      },
    };

    expect(saveDraft(tab, A, emptyDraft(JOB))).toBe(false);
  });
});

// Spec: agent-os/specs/2026-12-18-0900-web-new-job-drawer (F1 draft): the draft lives in the
// tab's sessionStorage, one per person and business (B390, spec
// agent-os/specs/2026-12-22-1100-clear-reads-on-sign-out: the key holds the user id).
import { describe, expect, it } from "vitest";
import { clearDraft, clearDrafts, readDraft, saveDraft } from "./draft-store";
import { emptyDraft } from "./form";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const ME = "user-a";
const OTHER = "user-b";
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

    const saved = saveDraft(tab, ME, A, draft);

    expect(saved).toBe(true);
    expect(readDraft(tab, ME, A)).toEqual(draft);
    expect(readDraft(tab, ME, B)).toBeNull();
  });

  it("Given a saved draft, when the job is created, then the draft is gone", () => {
    const tab = memoryStorage();
    saveDraft(tab, ME, A, { ...emptyDraft(JOB), phone: "7185550142" });

    clearDraft(tab, ME, A);

    expect(readDraft(tab, ME, A)).toBeNull();
  });

  it("Given broken data in the tab, when the draft is read, then none comes back", () => {
    const tab = memoryStorage();
    tab.setItem(`jovi.newJob.${ME}.${A}`, "{not json");

    expect(readDraft(tab, ME, A)).toBeNull();
  });

  it("Given storage that refuses writes, when the draft is saved, then it says so instead of throwing", () => {
    const tab = {
      ...memoryStorage(),
      setItem: () => {
        throw new Error("full");
      },
    };

    expect(saveDraft(tab, ME, A, emptyDraft(JOB))).toBe(false);
  });

  it("Given a draft left by owner A, when owner B of the same business reads it, then none comes back", () => {
    const tab = memoryStorage();
    saveDraft(tab, ME, A, { ...emptyDraft(JOB), phone: "7185550142" });

    const read = readDraft(tab, OTHER, A);

    expect(read).toBeNull();
  });

  it("Given a saved New job draft, when the session ends, then every New job draft is gone from the tab and other tab values stay", () => {
    const tab = memoryStorage();
    tab.setItem("other.value", "kept");
    saveDraft(tab, ME, A, emptyDraft(JOB));
    saveDraft(tab, ME, B, emptyDraft(JOB));
    saveDraft(tab, OTHER, A, emptyDraft(JOB));
    // The key from before B390.
    tab.setItem(`jovi.newJob.${A}`, "{}");

    clearDrafts(tab);

    const keys = Array.from({ length: tab.length }, (_, index) => tab.key(index));
    expect(keys).toEqual(["other.value"]);
  });

  it("Given storage that is blocked, when the drafts are cleared, then nothing is thrown", () => {
    const blocked = () => {
      throw new Error("blocked");
    };
    const tab: Storage = {
      get length(): number {
        return blocked();
      },
      clear: blocked,
      getItem: blocked,
      key: blocked,
      removeItem: blocked,
      setItem: blocked,
    };

    expect(() => clearDrafts(tab)).not.toThrow();
  });
});

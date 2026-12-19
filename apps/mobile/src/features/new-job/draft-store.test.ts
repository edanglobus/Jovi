// Spec: agent-os/specs/2026-12-14-1150-create-job-screen ("An unsent draft is saved and comes back")
import { describe, expect, it } from "vitest";
import { createDraftStore, DRAFT_MAX_AGE_MS, type DraftStorage } from "./draft-store";
import { emptyDraft } from "./form";

const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";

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

describe("draft store", () => {
  it("Given an unsent draft, when the app is closed and opened again, then the same draft comes back", async () => {
    const storage = memoryStorage();
    const draft = { ...emptyDraft(JOB), phone: "5551234567", street: "1 Main St", urgent: true };
    await createDraftStore(storage, OLIVE, BUSINESS).save(draft);

    expect(await createDraftStore(storage, OLIVE, BUSINESS).load()).toEqual(draft);
  });

  it("Given a draft of one person, when another person signs in on the phone, then they don't get it", async () => {
    const storage = memoryStorage();
    await createDraftStore(storage, OLIVE, BUSINESS).save({
      ...emptyDraft(JOB),
      phone: "5551234567",
    });

    expect(await createDraftStore(storage, ANN, BUSINESS).load()).toBeNull();
  });

  it("Given a draft for one business, when New job opens for another, then the draft does not move there", async () => {
    const storage = memoryStorage();
    await createDraftStore(storage, OLIVE, BUSINESS).save({
      ...emptyDraft(JOB),
      phone: "5551234567",
    });

    expect(await createDraftStore(storage, OLIVE, OTHER_BUSINESS).load()).toBeNull();
  });

  it("Given a draft older than a day, when loaded, then it is dropped and removed", async () => {
    const storage = memoryStorage();
    let time = 1_000;
    const store = createDraftStore(storage, OLIVE, BUSINESS, () => time);
    await store.save({ ...emptyDraft(JOB), phone: "5551234567" });
    time += DRAFT_MAX_AGE_MS - 1;
    expect(await store.load()).not.toBeNull();
    time += 2;
    expect(await store.load()).toBeNull();
    expect(storage.values.size).toBe(0);
  });

  it("Given the job was created, when the draft is cleared, then nothing comes back", async () => {
    const storage = memoryStorage();
    const store = createDraftStore(storage, OLIVE, BUSINESS);
    await store.save({ ...emptyDraft(JOB), phone: "5551234567" });
    await store.clear();

    expect(await store.load()).toBeNull();
    expect(storage.values.size).toBe(0);
  });

  it("Given a saved value that is broken or from an older shape, when loaded, then it is dropped, not shown", async () => {
    const storage = memoryStorage();
    const store = createDraftStore(storage, OLIVE, BUSINESS);
    await storage.setItem(store.key, "{not json");
    expect(await store.load()).toBeNull();
    await storage.setItem(store.key, JSON.stringify({ savedAt: 1, draft: { phone: 5 } }));
    expect(await store.load()).toBeNull();
  });

  it("Given a blank draft, when saved, then the stored draft is removed instead", async () => {
    const storage = memoryStorage();
    const store = createDraftStore(storage, OLIVE, BUSINESS);
    await store.save({ ...emptyDraft(JOB), phone: "5551234567" });
    await store.save(emptyDraft(JOB));
    expect(storage.values.size).toBe(0);
  });

  it("Given a user id, when the key is made, then it only has characters secure-store allows", () => {
    expect(createDraftStore(memoryStorage(), OLIVE, BUSINESS).key).toMatch(/^[A-Za-z0-9._-]+$/);
  });
});

// Spec: agent-os/specs/2026-12-14-2355-schedule-time (draft keeps the picked time)
describe("draft store: When", () => {
  it("Given a picked time, when the app is closed and opened again, then the draft shows Pick date & time with the same time", async () => {
    const storage = memoryStorage();
    const draft = {
      ...emptyDraft(JOB),
      street: "1 Main St",
      when: "scheduled" as const,
      scheduledAt: "2026-12-15T17:00:00.000Z",
    };
    await createDraftStore(storage, OLIVE, BUSINESS).save(draft);

    const loaded = await createDraftStore(storage, OLIVE, BUSINESS).load();

    expect(loaded).toMatchObject({ when: "scheduled", scheduledAt: "2026-12-15T17:00:00.000Z" });
  });

  it("Given a draft saved before this change (no when field), when New job opens, then the draft loads with When Now", async () => {
    const storage = memoryStorage();
    const store = createDraftStore(storage, OLIVE, BUSINESS);
    const { when: _when, scheduledAt: _at, ...old } = { ...emptyDraft(JOB), street: "1 Main St" };
    storage.values.set(store.key, JSON.stringify({ savedAt: Date.now(), draft: old }));

    const loaded = await store.load();

    expect(loaded).toMatchObject({ street: "1 Main St", when: "now", scheduledAt: null });
  });
});

// Spec: agent-os/specs/2026-12-19-0425-customer-email-field (B133)
describe("draft store customer email", () => {
  it("Given a draft saved before B133 without customerEmail, when it is loaded, then customerEmail is empty", async () => {
    const storage = memoryStorage();
    const store = createDraftStore(storage, OLIVE, BUSINESS);
    const { customerEmail: _email, ...older } = {
      ...emptyDraft(JOB),
      phone: "5551234567",
      customerEmail: "",
    };
    await storage.setItem(store.key, JSON.stringify({ savedAt: Date.now(), draft: older }));

    const loaded = await store.load();

    expect(loaded?.phone).toBe("5551234567");
    expect(loaded?.customerEmail).toBe("");
  });
});

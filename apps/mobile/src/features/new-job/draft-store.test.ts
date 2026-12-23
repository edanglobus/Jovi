// Spec: agent-os/specs/2026-12-14-1150-create-job-screen ("An unsent draft is saved and comes back")
import { type AuthSession, createSessionStore, unconfiguredAuthClient } from "@jovi/shared";
import { describe, expect, it, vi } from "vitest";
import {
  createDraftStore,
  DRAFT_KEY_PREFIX,
  DRAFT_MAX_AGE_MS,
  type DraftStorage,
  followDrafts,
} from "./draft-store";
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

// Spec: agent-os/specs/2026-12-23-0941-clear-exports-and-draft (B489). Assumed:
// `followDrafts(storage, { session, onSignOut, onAccountWipe, now })` runs at module load, keeps the
// wipes in line and answers `settled()`; `createDraftStore` takes `stillSignedIn` as its last
// argument, as `createSavedReads` does.
describe("New job draft leaves the phone (B489)", () => {
  const DANI = OLIVE;
  const MIKE = ANN;
  const START = Date.UTC(2026, 11, 23, 9);
  const INDEX_KEY = "jovi.newJob.draft.index";
  const typed = (phone = "5551234567") => ({ ...emptyDraft(JOB), phone, street: "1 Main St" });

  /** One phone: its storage and clock outlive each app start. */
  function phone() {
    const storage = memoryStorage();
    const device = {
      ...storage,
      time: START,
      /** Drafts on the phone, without the list that names them. */
      drafts: () =>
        [...storage.values.keys()].filter(
          (key) => key.startsWith(DRAFT_KEY_PREFIX) && key !== INDEX_KEY,
        ),
      async start(userId: string | null) {
        let saved: AuthSession | null = userId ? { userId, accessToken: `token-${userId}` } : null;
        let changed: (session: AuthSession | null) => void = () => undefined;
        const session = createSessionStore({
          ...unconfiguredAuthClient,
          getSession: async () => saved,
          onSessionChange: (listener) => {
            changed = listener;
            return () => undefined;
          },
        });
        const signOutSteps: (() => Promise<void>)[] = [];
        const wipeSteps: ((userId: string) => Promise<void>)[] = [];
        const wipes = followDrafts(device, {
          session,
          onSignOut: (step: () => Promise<void>) => {
            signOutSteps.push(step);
            return () => undefined;
          },
          onAccountWipe: (step: (userId: string) => Promise<void>) => {
            wipeSteps.push(step);
            return () => undefined;
          },
          now: () => device.time,
        });
        await session.start();
        await wipes.settled();
        const isSignedIn = (id: string) => {
          const state = session.state();
          return state.status === "signed_in" && state.session.userId === id;
        };
        return {
          store: (id: string, businessId = BUSINESS) =>
            createDraftStore(
              device,
              id,
              businessId,
              () => device.time,
              () => isSignedIn(id),
            ),
          /** As auth/sign-out.ts: the session ends, then the steps are awaited. */
          async signOut() {
            await session.signOut();
            await Promise.allSettled(signOutSteps.map((step) => step()));
          },
          async sessionEnds() {
            await session.signOutIfToken(`token-${userId}`);
            await wipes.settled();
          },
          async signIn(id: string, token = `token-${id}`) {
            saved = { userId: id, accessToken: token };
            changed(saved);
            await wipes.settled();
          },
          async wipeAccount(id: string) {
            await Promise.all(wipeSteps.map((step) => step(id)));
          },
        };
      },
      /** A draft of this person, typed in an earlier run of the app. */
      async hasDraftOf(userId: string, businessId = BUSINESS) {
        await createDraftStore(device, userId, businessId, () => device.time).save(typed());
      },
    };
    return device;
  }

  it("Given drafts of Dani in two businesses, when she signs out, then both are gone from the phone before the sign out ends", async () => {
    const device = phone();
    const app = await device.start(DANI);
    await app.store(DANI, BUSINESS).save(typed());
    await app.store(DANI, OTHER_BUSINESS).save(typed());
    const before = device.drafts().length;

    await app.signOut();

    expect(before).toBe(2);
    expect(device.drafts()).toEqual([]);
  });

  it("Given Dani's unsent draft, when the app is closed and opened again with her signed in, then it comes back", async () => {
    const device = phone();
    await (await device.start(DANI)).store(DANI).save(typed());

    const next = await device.start(DANI);

    expect(await next.store(DANI).load()).toEqual(typed());
  });

  it("Given Dani's session ended by itself, when she logs in again within 24 hours, then her draft comes back", async () => {
    const device = phone();
    const app = await device.start(DANI);
    await app.store(DANI).save(typed());

    await app.sessionEnds();
    device.time += DRAFT_MAX_AGE_MS - 1;
    await app.signIn(DANI, "new-log-in");

    expect(await app.store(DANI).load()).toEqual(typed());
  });

  it.each(["signs in", "is signed in at app start"])(
    "Given Dani's session ended by itself, when Mike %s, then her draft is gone and his stays",
    async (how) => {
      const device = phone();
      await device.hasDraftOf(MIKE);
      const his = device.drafts();
      await device.hasDraftOf(DANI);
      // Nobody signed in: her session ended by itself.
      const app = await device.start(null);
      const before = device.drafts().length;

      if (how === "signs in") await app.signIn(MIKE);
      else await device.start(MIKE);

      expect(before).toBe(2);
      expect(device.drafts()).toEqual(his);
    },
  );

  it.each([
    ["signed in", DANI],
    ["not signed in", null],
  ])(
    "Given a draft older than 24 hours, when the app starts, %s, then it is gone without New job being opened",
    async (_words, userId) => {
      const device = phone();
      await device.hasDraftOf(DANI);
      device.time += DRAFT_MAX_AGE_MS + 1;

      await device.start(userId);

      expect(device.drafts()).toEqual([]);
    },
  );

  it.each(["the app starts", "New job opens"])(
    "Given a draft whose saved time is later than now (clock turned back), when %s, then it is gone",
    async (how) => {
      const device = phone();
      const app = await device.start(DANI);
      await app.store(DANI).save(typed());
      const before = device.drafts().length;
      device.time -= 1;

      if (how === "the app starts") await device.start(DANI);
      else expect(await app.store(DANI).load()).toBeNull();

      expect(before).toBe(1);
      expect(device.drafts()).toEqual([]);
    },
  );

  it("Given a refreshed session of the same person, when it arrives, then the phone's storage is not read", async () => {
    const device = phone();
    const app = await device.start(DANI);
    await app.store(DANI).save(typed());
    const read = vi.spyOn(device, "getItem");

    await app.signIn(DANI, "refreshed-token");

    expect(read).not.toHaveBeenCalled();
    expect(device.drafts()).toHaveLength(1);
  });

  it("Given Dani's draft can't be removed when Mike signs in, when his session refreshes, then the wipe runs again and it is gone", async () => {
    const device = phone();
    const app = await device.start(DANI);
    await app.store(DANI).save(typed());
    const remove = device.removeItem;
    device.removeItem = async () => {
      throw new Error("keychain locked");
    };

    await app.signIn(MIKE);
    const afterSignIn = device.drafts().length;
    device.removeItem = remove;
    await app.signIn(MIKE, "refreshed-token");

    expect(afterSignIn).toBe(1);
    expect(device.drafts()).toEqual([]);
  });

  it("Given New job is open with a draft, when Dani signs out and the closing form saves, then nothing is written", async () => {
    const device = phone();
    const app = await device.start(DANI);
    const open = app.store(DANI);
    await open.save(typed());

    await app.signOut();
    await open.save(typed("5559876543")).catch(() => undefined);

    expect(device.drafts()).toEqual([]);
  });

  it("Given a save is on its way, when Dani signs out, then the draft is gone after both end", async () => {
    const device = phone();
    const app = await device.start(DANI);
    const store = app.store(DANI);
    const write = device.setItem;
    let finish: () => void = () => undefined;
    const finished = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const onItsWay = new Promise<void>((started) => {
      device.setItem = async (key, value) => {
        if (key === store.key) {
          started();
          await finished;
        }
        await write(key, value);
      };
    });

    const saving = store.save(typed());
    await onItsWay;
    const signingOut = app.signOut();
    // The wipe gets every chance to run first.
    await new Promise((resolve) => setTimeout(resolve, 0));
    finish();
    await Promise.all([saving, signingOut]);

    expect(device.drafts()).toEqual([]);
  });

  it("Given a draft can't be removed, when Dani signs out, then the sign out still ends and the next wipe removes it", async () => {
    const device = phone();
    const app = await device.start(DANI);
    await app.store(DANI).save(typed());
    const remove = device.removeItem;
    device.removeItem = async () => {
      throw new Error("keychain locked");
    };

    await app.signOut();
    const afterSignOut = device.drafts().length;
    device.removeItem = remove;
    await app.signIn(MIKE);

    expect(afterSignOut).toBe(1);
    expect(device.drafts()).toEqual([]);
  });

  it("Given a draft saved by an older build, when New job opens and Dani signs out, then it is gone", async () => {
    const device = phone();
    const app = await device.start(DANI);
    const store = app.store(DANI);
    // Only the draft: an older build had no list of drafts.
    device.values.set(store.key, JSON.stringify({ savedAt: device.time, draft: typed() }));

    const opened = await store.load();
    await app.signOut();

    expect(opened).toEqual(typed());
    expect(device.drafts()).toEqual([]);
  });

  it.each([
    ["with Dani signed in", DANI],
    ["at an app start with nobody signed in", null],
  ])(
    "Given Dani's account is deleted, when the wipe runs %s, then her drafts are gone and Mike's stay",
    async (_words, userId) => {
      const device = phone();
      const app = await device.start(userId);
      await device.hasDraftOf(MIKE);
      const his = device.drafts();
      await device.hasDraftOf(DANI, BUSINESS);
      await device.hasDraftOf(DANI, OTHER_BUSINESS);
      const before = device.drafts().length;

      await app.wipeAccount(DANI);

      expect(before).toBe(3);
      expect(device.drafts()).toEqual(his);
    },
  );

  it("Given Dani's account is deleted, when the wipe runs at an app start, then the root layout has loaded the drafts' wipe", () => {
    // The app has no @types/node: what this test uses of it, typed here.
    const fs = (
      globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
    ).process.getBuiltinModule("node:fs") as {
      readFileSync(path: URL, encoding: "utf8"): string;
      readdirSync(path: URL): string[];
    };
    const hooks = new URL("./hooks/", import.meta.url);

    const layout = fs.readFileSync(new URL("../../app/_layout.tsx", import.meta.url), "utf8");
    const atLoad = fs
      .readdirSync(hooks)
      .filter((file) => /^followDrafts\(/m.test(fs.readFileSync(new URL(file, hooks), "utf8")));

    expect(layout).toMatch(/^import "\.\.\/features\/new-job";$/m);
    expect(atLoad).toHaveLength(1);
  });

  // The token's claims say owner or tech: the wipe must not look at them.
  it.each([
    ["owner", "A", BUSINESS],
    ["owner", "B", OTHER_BUSINESS],
    ["tech", "A", BUSINESS],
    ["tech", "B", OTHER_BUSINESS],
  ])(
    "Given the %s in business %s, when they leave the phone, then the same wipes run with no role and no business id",
    async (role, _name, businessId) => {
      const device = phone();
      const app = await device.start(null);
      await app.signIn(DANI, `claims: ${role}`);
      await app.store(DANI, businessId).save(typed());
      const before = device.drafts().length;

      await app.signOut();

      expect(before).toBe(1);
      expect(device.drafts()).toEqual([]);
    },
  );
});

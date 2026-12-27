// Keeps the unsent New job draft on the phone (F1: it comes back after the app is closed). It
// holds phone and address, so it goes to secure-store (chunked), never AsyncStorage.
import type { SessionStore } from "@jovi/shared";
import { z } from "zod";
import { draftSchema, isBlankDraft, type NewJobDraft } from "./form";

/** Storage key start; the person and the business follow. */
export const DRAFT_KEY_PREFIX = "jovi.newJob.draft";

/** In place of the business: one Add a job draft per person, as its business is picked in the form (B436). */
export const OWN_DRAFT = "own";

/** A draft older than this is dropped on load and at app start: customer details don't stay on a phone for good. */
export const DRAFT_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** The storage shape the auth feature's device storage gives; tests pass a map. */
export interface DraftStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

const savedSchema = z.object({ savedAt: z.number(), draft: draftSchema });

// secure-store keys allow only letters, digits, ".", "-" and "_".
const keyPart = (id: string) => id.replace(/[^A-Za-z0-9-]/g, "");

const personKeys = (userId: string) => `${DRAFT_KEY_PREFIX}.${keyPart(userId)}.`;

/** Names the saved drafts: the secure store can't list its keys, and a wipe must find them. */
const INDEX_KEY = `${DRAFT_KEY_PREFIX}.index`;

// Loads, saves and wipes run one at a time per storage: a wipe never misses a save on its way.
const lines = new WeakMap<DraftStorage, Promise<unknown>>();
function inLine<T>(storage: DraftStorage, work: () => Promise<T>): Promise<T> {
  const run = (lines.get(storage) ?? Promise.resolve()).then(work);
  lines.set(
    storage,
    run.catch(() => undefined),
  );
  return run;
}

/** JSON checked by its schema; null when it is missing or broken (a write cut short). */
function parsed<T>(schema: z.ZodType<T>, text: string | null): T | null {
  try {
    return text === null ? null : schema.parse(JSON.parse(text));
  } catch {
    return null;
  }
}

// These three run inside `inLine` only. A storage that can't be read throws: an index taken for
// empty would forget the other drafts.
const readIndex = async (storage: DraftStorage): Promise<string[]> =>
  parsed(z.array(z.string()), await storage.getItem(INDEX_KEY)) ?? [];

async function changeIndex(storage: DraftStorage, next: (keys: string[]) => string[]) {
  const before = await readIndex(storage);
  const after = next(before);
  // Only a key added or taken away changes it, so the length says it all.
  if (after.length === before.length) return;
  if (after.length === 0) await storage.removeItem(INDEX_KEY);
  else await storage.setItem(INDEX_KEY, JSON.stringify(after));
}

const watchers = new Set<() => void>();

/** Runs after any draft was saved, put aside or removed, so Today's list of them stays true. Answers how to stop. */
export function watchDrafts(watcher: () => void): () => void {
  watchers.add(watcher);
  return () => {
    watchers.delete(watcher);
  };
}

const told = async <T>(work: Promise<T>): Promise<T> => {
  const result = await work;
  for (const watcher of watchers) watcher();
  return result;
};

/** The draft first: one that can't be removed keeps its name, so the next wipe tries again. */
async function removeDraft(storage: DraftStorage, key: string): Promise<void> {
  await storage.removeItem(key);
  await changeIndex(storage, (keys) => keys.filter((one) => one !== key));
}

const nameDraft = (storage: DraftStorage, key: string) =>
  changeIndex(storage, (keys) => (keys.includes(key) ? keys : [...keys, key]));

type SavedDraft = z.infer<typeof savedSchema>;

/** The saved draft, or null when it is missing, broken or too old. */
function goodDraft(text: string | null, now: number): SavedDraft | null {
  const saved = parsed(savedSchema, text);
  if (saved === null) return null;
  // A time ahead of now means the clock was turned back: its age is unknown, so it is too old.
  const age = now - saved.savedAt;
  return age >= 0 && age <= DRAFT_MAX_AGE_MS ? saved : null;
}

/** Named first: a draft the index doesn't name would stay after sign out. */
async function writeDraft(storage: DraftStorage, key: string, saved: SavedDraft): Promise<void> {
  await nameDraft(storage, key);
  await storage.setItem(key, JSON.stringify(saved));
}

/** Removes the drafts that `goes` picks. Tries them all, then throws the first failure. */
function wipeDrafts(
  storage: DraftStorage,
  goes: (key: string) => boolean | Promise<boolean>,
): Promise<void> {
  return inLine(storage, async () => {
    const failures: unknown[] = [];
    for (const key of await readIndex(storage)) {
      try {
        if (await goes(key)) await removeDraft(storage, key);
      } catch (error) {
        failures.push(error);
      }
    }
    if (failures.length > 0) throw failures[0];
  });
}

/**
 * Makes the drafts leave the phone with their person. Run it once, at module load. A session that
 * ended by itself keeps the draft for that same person: they did not ask to leave.
 */
export function followDrafts(
  storage: DraftStorage,
  deps: {
    session: Pick<SessionStore, "state" | "subscribe">;
    onSignOut: (step: () => Promise<void>) => () => void;
    onAccountWipe: (step: (userId: string) => Promise<void>) => () => void;
    now: () => number;
  },
) {
  const personNow = () => {
    const state = deps.session.state();
    return state.status === "signed_in" ? state.session.userId : null;
  };
  const wipeOthers = () =>
    wipeDrafts(storage, (key) => {
      const person = personNow();
      return person === null || !key.startsWith(personKeys(person));
    });
  let last: Promise<void> = Promise.resolve();
  const run = (wipe: Promise<void>) => {
    last = wipe.catch((error: unknown) => {
      // The drafts stay named, so the next wipe tries again.
      console.warn("draft not removed", error instanceof Error ? error.name : "unknown");
    });
    return last;
  };

  void run(
    wipeDrafts(storage, async (key) => goodDraft(await storage.getItem(key), deps.now()) === null),
  );
  // Not `onPersonLeaves`: Mike must also be seen when Dani's session ended before he signed in.
  let wipedFor: string | null = null;
  const onSession = () => {
    const person = personNow();
    // A refreshed session of the same person has nothing to wipe.
    if (person === wipedFor) return;
    wipedFor = person;
    if (person === null) return;
    const wipe = wipeOthers().catch((error: unknown) => {
      // Still owed: the next session change tries again.
      wipedFor = null;
      throw error;
    });
    void run(wipe);
  };
  deps.session.subscribe(onSession);
  onSession();
  deps.onSignOut(() => run(wipeOthers()));
  // This one may throw: the account's mark then stays, and the wipe runs again.
  deps.onAccountWipe((userId) => wipeDrafts(storage, (key) => key.startsWith(personKeys(userId))));
  return {
    /** The last wipe has ended. */
    settled: () => last,
  };
}

const draftKey = (userId: string, businessId: string) =>
  `${personKeys(userId)}${keyPart(businessId)}`;
/** A job put aside stands beside the business's own draft, so every wipe finds it too. */
const asideKey = (userId: string, businessId: string, jobId: string) =>
  `${draftKey(userId, businessId)}.${keyPart(jobId)}`;

export interface UnfinishedJob {
  businessId: string;
  draft: NewJobDraft;
  /** Put aside with Finish later; else it is the business's own draft, back when New job opens. */
  isAside: boolean;
}

/** Jobs not finished (B858): several can wait on Today while New job takes the next call. */
export function createUnfinishedJobs(
  storage: DraftStorage,
  userId: string,
  now: () => number = Date.now,
  stillSignedIn: () => boolean = () => true,
) {
  const read = async (key: string) => goodDraft(await storage.getItem(key), now());
  /** The business's own draft moves aside, so nothing typed is written over. */
  const putAside = async (businessId: string) => {
    const key = draftKey(userId, businessId);
    const own = await read(key);
    if (own) await writeDraft(storage, asideKey(userId, businessId, own.draft.id), own);
    await removeDraft(storage, key);
  };
  return {
    /** Of these businesses, the one typed last first. */
    list: (businessIds: readonly string[]): Promise<UnfinishedJob[]> =>
      inLine(storage, async () => {
        const found: (UnfinishedJob & { savedAt: number })[] = [];
        const keys = await readIndex(storage);
        for (const businessId of businessIds) {
          const own = draftKey(userId, businessId);
          for (const key of keys.filter((one) => one === own || one.startsWith(`${own}.`))) {
            const saved = await read(key);
            if (saved) found.push({ businessId, isAside: key !== own, ...saved });
          }
        }
        return found
          .sort((a, b) => b.savedAt - a.savedAt)
          .map(({ businessId, draft, isAside }) => ({ businessId, draft, isAside }));
      }),
    /** Finish later: New job then opens empty. */
    finishLater: (businessId: string): Promise<void> =>
      told(
        inLine(storage, async () => {
          if (stillSignedIn()) await putAside(businessId);
        }),
      ),
    /** The job is the business's own draft again, and what was there waits in its place. */
    resume: (businessId: string, jobId: string): Promise<void> =>
      told(
        inLine(storage, async () => {
          const from = asideKey(userId, businessId, jobId);
          const saved = await read(from);
          // Opened twice: it is the own draft already.
          if (!saved || !stillSignedIn()) return;
          await putAside(businessId);
          await writeDraft(storage, draftKey(userId, businessId), saved);
          await removeDraft(storage, from);
        }),
      ),
  };
}

/**
 * One draft per person and business: someone else on the same phone never sees it, and a draft
 * never moves to another business. `stillSignedIn` is false once the person left: New job saves
 * when it closes, and a sign out closes it.
 */
export function createDraftStore(
  storage: DraftStorage,
  userId: string,
  businessId: string,
  now: () => number = Date.now,
  stillSignedIn: () => boolean = () => true,
) {
  const key = draftKey(userId, businessId);
  return {
    key,
    /** The saved draft, or null when there is none, it is broken, or it is too old. */
    load: (): Promise<NewJobDraft | null> =>
      inLine(storage, async () => {
        const text = await storage.getItem(key);
        if (text === null) return null;
        const saved = goodDraft(text, now());
        if (saved === null) {
          await removeDraft(storage, key);
          return null;
        }
        // An older build named no drafts. A failure here must not hide the draft: a save names it too.
        await nameDraft(storage, key).catch(() => undefined);
        return saved.draft;
      }),
    /** A blank draft removes the saved one. */
    save: (draft: NewJobDraft): Promise<void> =>
      told(
        inLine(storage, async () => {
          if (isBlankDraft(draft)) return removeDraft(storage, key);
          if (!stillSignedIn()) return;
          await writeDraft(storage, key, { savedAt: now(), draft });
        }),
      ),
    clear: () => told(inLine(storage, () => removeDraft(storage, key))),
  };
}

export type DraftStore = ReturnType<typeof createDraftStore>;

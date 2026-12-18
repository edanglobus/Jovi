// The last good schedule and its jobs, kept per person on the phone (F15), shown when a read
// finds no network. They hold addresses and phones: secure store only, for 24 h at most, and
// cleared on sign out and at start for anyone not signed in.
// Spec: agent-os/specs/2026-12-15-0715-offline-moves
import {
  type ApiResult,
  activeJobStatuses,
  getJobWork,
  getMySchedule,
  type JobWork,
  type MySchedule,
  type SessionState,
} from "@jovi/shared";
import { z } from "zod";

/** Storage key start; the person follows. */
export const SAVED_READS_KEY_PREFIX = "jovi.savedReads";
/** Who has saved reads on the phone, so a start can remove those of anyone not signed in. */
export const SAVED_READS_INDEX_KEY = `${SAVED_READS_KEY_PREFIX}.index`;
/**
 * product-spec.md 8.6: a tech sees a customer's address and phone from accept until 24 h after
 * close. A copy is saved only while its job is active, so the job closes after it was saved:
 * 24 h from saving is never later than 24 h from close, and no close time is needed.
 */
export const SAVED_READS_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** The storage shape of the auth feature's device storage; tests pass a map. */
export interface SavedReadsStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** A read failed with this API code; the hooks turn it into ApiFailure. */
export class ReadFailure extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

const jobKey = (businessId: string, jobId: string) => `${businessId}.${jobId}`;

const savedJobSchema = z.object({ savedAt: z.number(), work: getJobWork.response.schema });
// Jobs are checked one by one: a job saved by an older app (say, with no number) drops alone and
// the schedule stays.
const savedSchema = z.object({
  savedAt: z.number(),
  schedule: getMySchedule.response.schema,
  jobs: z.record(z.string(), z.unknown()),
});
type Saved = {
  savedAt: number;
  schedule: MySchedule;
  jobs: Record<string, { savedAt: number; work: JobWork }>;
};

// secure-store keys allow only letters, digits, ".", "-" and "_".
const keyPart = (id: string) => id.replace(/[^A-Za-z0-9-]/g, "");
const keyOf = (userId: string) => `${SAVED_READS_KEY_PREFIX}.${keyPart(userId)}`;

// The index is read, changed and written one change at a time per storage.
const indexChains = new WeakMap<SavedReadsStorage, Promise<unknown>>();
function changeIndex(
  storage: SavedReadsStorage,
  next: (ids: string[]) => Promise<string[]>,
): Promise<void> {
  const run = (indexChains.get(storage) ?? Promise.resolve()).then(async () => {
    const before = await readIndex(storage);
    const after = await next(before);
    if (after.length === before.length && after.every((id, i) => id === before[i])) return;
    if (after.length === 0) await storage.removeItem(SAVED_READS_INDEX_KEY);
    else await storage.setItem(SAVED_READS_INDEX_KEY, JSON.stringify(after));
  });
  indexChains.set(
    storage,
    run.catch(() => undefined),
  );
  return run;
}

async function readIndex(storage: SavedReadsStorage): Promise<string[]> {
  try {
    const raw = await storage.getItem(SAVED_READS_INDEX_KEY);
    const parsed = z.array(z.string()).safeParse(raw === null ? [] : JSON.parse(raw));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

/**
 * Removes the saved reads of everyone but `keep` (null: everyone). One that fails to go stays in
 * the index, so the next clear tries again. Never throws.
 */
export function clearSavedReadsExcept(storage: SavedReadsStorage, keep: string | null) {
  return changeIndex(storage, async (ids) => {
    const left: string[] = [];
    for (const id of ids) {
      if (id === keep) left.push(id);
      else await storage.removeItem(keyOf(id)).catch(() => left.push(id));
    }
    return left;
  }).catch(() => undefined);
}

/**
 * Clears saved reads of anyone not signed in, once the session is loaded and at every change
 * after (sign out, someone else signs in, a 401). Covers a kill or crash before a sign out ended.
 */
export function watchSavedReads(
  storage: SavedReadsStorage,
  session: { state(): SessionState; subscribe(listener: () => void): () => void },
) {
  let last: Promise<void> = Promise.resolve();
  const sweep = () => {
    const state = session.state();
    if (state.status === "loading") return;
    const keep = state.status === "signed_in" ? state.session.userId : null;
    last = clearSavedReadsExcept(storage, keep);
  };
  const stop = session.subscribe(sweep);
  sweep();
  return {
    /** The last clear has ended. */
    settled: () => last,
    stop,
  };
}

/**
 * One saved copy per person. Reads that fail, hold broken data or are older than the limit give
 * nothing, never a crash; an old copy is removed from the phone when read. `stillSignedIn` is
 * false once the person left, so a read that ends after sign out saves nothing.
 */
export function createSavedReads(
  storage: SavedReadsStorage,
  userId: string,
  now: () => number = Date.now,
  stillSignedIn: () => boolean = () => true,
) {
  const storageKey = keyOf(userId);
  // A time ahead of now means the clock was turned back: its age is unknown, so it is too old.
  const tooOld = (savedAt: number) => {
    const age = now() - savedAt;
    return age < 0 || age > SAVED_READS_MAX_AGE_MS;
  };

  /** Removes this person's copy and their index entry. */
  // A copy that fails to go keeps its index entry: the next clear tries again.
  const clear = () =>
    changeIndex(storage, async (ids) => {
      await storage.removeItem(storageKey);
      return ids.filter((id) => id !== userId);
    }).catch(() => undefined);
  // A failed write keeps the last copy: the screen already shows the fresh answer.
  const write = async (saved: Saved) => {
    if (!stillSignedIn()) return;
    try {
      // In the index first: a copy the index doesn't name could stay after sign out.
      await changeIndex(storage, async (ids) => (ids.includes(userId) ? ids : [...ids, userId]));
      // In line with the clears, so a sign out that started after the check above wins.
      await changeIndex(storage, async (ids) => {
        if (stillSignedIn()) await storage.setItem(storageKey, JSON.stringify(saved));
        return ids;
      });
    } catch {
      // Nothing to show: the next good read tries again.
    }
  };
  /** The saved copy within the limit; an old schedule takes its jobs with it, an old job goes. */
  const read = async (): Promise<Saved | null> => {
    let saved: Saved;
    let jobCount: number;
    try {
      const raw = await storage.getItem(storageKey);
      const parsed = savedSchema.safeParse(raw === null ? null : JSON.parse(raw));
      if (!parsed.success) return null;
      const { jobs: rawJobs, ...rest } = parsed.data;
      jobCount = Object.keys(rawJobs).length;
      const jobs: Saved["jobs"] = {};
      for (const [key, value] of Object.entries(rawJobs)) {
        const job = savedJobSchema.safeParse(value);
        if (job.success) jobs[key] = job.data as Saved["jobs"][string];
      }
      saved = { ...(rest as Omit<Saved, "jobs">), jobs };
    } catch {
      return null;
    }
    if (tooOld(saved.savedAt)) {
      await clear();
      return null;
    }
    const fresh = Object.entries(saved.jobs).filter(([, job]) => !tooOld(job.savedAt));
    if (fresh.length === jobCount) return saved;
    const kept = { ...saved, jobs: Object.fromEntries(fresh) };
    await write(kept);
    return kept;
  };

  return {
    schedule: async (): Promise<MySchedule | null> => (await read())?.schedule ?? null,
    job: async (businessId: string, jobId: string): Promise<JobWork | null> =>
      (await read())?.jobs[jobKey(businessId, jobId)]?.work ?? null,
    /** Keeps the schedule and the saved jobs still on it. */
    async saveSchedule(schedule: MySchedule) {
      const onIt = new Set(schedule.jobs.map((job) => jobKey(job.businessId, job.id)));
      const jobs = Object.fromEntries(
        Object.entries((await read())?.jobs ?? {}).filter(([key]) => onIt.has(key)),
      );
      await write({ savedAt: now(), schedule, jobs });
    },
    /** Keeps a job only while it is active and on the saved schedule; a closed one leaves. */
    async saveJob(work: JobWork) {
      const saved = await read();
      if (!saved) return;
      const { businessId, id, status } = work.job;
      const key = jobKey(businessId, id);
      if (!(activeJobStatuses as readonly string[]).includes(status)) {
        if (!(key in saved.jobs)) return;
        const { [key]: _closed, ...jobs } = saved.jobs;
        await write({ ...saved, jobs });
        return;
      }
      const onIt = saved.schedule.jobs.some((j) => j.businessId === businessId && j.id === id);
      if (!onIt) return;
      await write({ ...saved, jobs: { ...saved.jobs, [key]: { savedAt: now(), work } } });
    },
    clear,
  };
}

export type SavedReads = ReturnType<typeof createSavedReads>;

export interface Read<T> {
  value: T;
  /** True when it is the saved copy because the read found no network. */
  saved: boolean;
}

/** A read that keeps its good answer, and falls back to the saved copy with no network. */
async function readOrSaved<T>(
  result: ApiResult<T>,
  keep: (value: T) => Promise<void>,
  saved: () => Promise<T | null>,
): Promise<Read<T>> {
  if (result.ok) {
    await keep(result.value);
    return { value: result.value, saved: false };
  }
  const { code } = result.error;
  const copy = code === "service_unavailable" ? await saved() : null;
  if (copy === null) throw new ReadFailure(code);
  return { value: copy, saved: true };
}

export async function readSchedule(
  fetch: () => Promise<ApiResult<MySchedule>>,
  reads: SavedReads,
): Promise<Read<MySchedule>> {
  return readOrSaved(await fetch(), reads.saveSchedule, reads.schedule);
}

export async function readJobWork(
  fetch: () => Promise<ApiResult<JobWork>>,
  reads: SavedReads,
  businessId: string,
  jobId: string,
): Promise<Read<JobWork>> {
  return readOrSaved(await fetch(), reads.saveJob, () => reads.job(businessId, jobId));
}

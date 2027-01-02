// The last good schedule and its jobs, kept per person on the phone (F15), shown when a read
// finds no network. They hold addresses and phones: secure store only, for 24 h at most, and
// cleared on sign out and at start for anyone not signed in. A job leaves when it is closed, handed
// back or gone (B433).
// Specs: agent-os/specs/2026-12-15-0715-offline-moves, 2026-12-23-0008-contact-ends-at-close
import {
  type ApiResult,
  activeJobStatuses,
  getJobWork,
  getMySchedule,
  isGoneCode,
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
 * The longest life of a copy, from saving. A job leaves at its close, but a phone with no network
 * can't hear about a cancel, so a copy never lives longer than this.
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

/** The saved text, and how many jobs it held; null when missing or broken (a write cut short). */
function parseSaved(raw: string | null): { saved: Saved; jobCount: number } | null {
  try {
    const parsed = savedSchema.safeParse(raw === null ? null : JSON.parse(raw));
    if (!parsed.success) return null;
    const { jobs: rawJobs, ...rest } = parsed.data;
    const jobs: Saved["jobs"] = {};
    for (const [key, value] of Object.entries(rawJobs)) {
      const job = savedJobSchema.safeParse(value);
      if (job.success) jobs[key] = job.data as Saved["jobs"][string];
    }
    const saved = { ...(rest as Omit<Saved, "jobs">), jobs };
    return { saved, jobCount: Object.keys(rawJobs).length };
  } catch {
    return null;
  }
}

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
  // Order of reads, in memory only (a restart ends every read): an answer counts by when its read
  // started. `savedJobs` and `savedSchedule` are the starts of what is stored, 0 from before.
  let ticks = 0;
  const startRead = () => ++ticks;
  let savedSchedule = 0;
  const savedJobs = new Map<string, number>();
  const leftJobs = new Map<string, number>();
  let leftAll = 0;
  const leftAfter = (key: string, started: number) => (leftJobs.get(key) ?? 0) > started;

  // The copy is read, changed and written one change at a time. Never throws.
  let chain: Promise<unknown> = Promise.resolve();
  const inLine = <T>(change: () => Promise<T>): Promise<T> => {
    const run = chain.then(change);
    chain = run.catch(() => undefined);
    return run;
  };

  /** False when not written: the last copy stays, and the screen already shows the fresh answer. */
  const write = async (saved: Saved): Promise<boolean> => {
    if (!stillSignedIn()) return false;
    let written = false;
    try {
      // In the index first: a copy the index doesn't name could stay after sign out.
      await changeIndex(storage, async (ids) => (ids.includes(userId) ? ids : [...ids, userId]));
      // In line with the clears, so a sign out that started after the check above wins.
      await changeIndex(storage, async (ids) => {
        if (stillSignedIn()) {
          await storage.setItem(storageKey, JSON.stringify(saved));
          written = true;
        }
        return ids;
      });
    } catch {
      // Nothing to show: the next good read tries again.
    }
    return written;
  };
  /**
   * The saved copy within the limit, without what left; an old schedule takes its jobs with it, an
   * old job goes. What left never shows, also when the phone can't write it.
   */
  const read = async (): Promise<Saved | null> => {
    if (leftAll > savedSchedule) {
      await clear();
      return null;
    }
    const raw = await storage.getItem(storageKey).catch(() => null);
    const parsed = parseSaved(raw);
    if (!parsed) return null;
    const { saved, jobCount } = parsed;
    if (tooOld(saved.savedAt)) {
      await clear();
      return null;
    }
    const rows = saved.schedule.jobs.filter(
      (row) => !leftAfter(jobKey(row.businessId, row.id), savedSchedule),
    );
    const fresh = Object.entries(saved.jobs).filter(
      ([key, job]) => !tooOld(job.savedAt) && !leftAfter(key, savedJobs.get(key) ?? 0),
    );
    if (fresh.length === jobCount && rows.length === saved.schedule.jobs.length) return saved;
    const kept = {
      ...saved,
      schedule: { ...saved.schedule, jobs: rows },
      jobs: Object.fromEntries(fresh),
    };
    await write(kept);
    return kept;
  };

  /** The job leaves, unless a read that started after `at` found it still the tech's. */
  const leaveAt = async (key: string, at: number): Promise<void> => {
    if ((savedJobs.get(key) ?? 0) > at || leftAfter(key, at)) return;
    leftJobs.set(key, at);
    // read() drops what left and writes the rest.
    await inLine(read);
  };

  return {
    startRead,
    schedule: async (): Promise<MySchedule | null> => (await inLine(read))?.schedule ?? null,
    job: async (businessId: string, jobId: string): Promise<JobWork | null> =>
      (await inLine(read))?.jobs[jobKey(businessId, jobId)]?.work ?? null,
    /** All of it with when it was saved, for the app's opening. */
    all: () => inLine(read),
    /** Keeps the schedule and the saved jobs still on it, unless a newer answer is kept. */
    saveSchedule: (schedule: MySchedule, started: number) =>
      inLine(async () => {
        if (started < savedSchedule || started < leftAll) return;
        const rows = schedule.jobs.filter(
          (row) => !leftAfter(jobKey(row.businessId, row.id), started),
        );
        const onIt = new Set(rows.map((row) => jobKey(row.businessId, row.id)));
        const jobs = Object.fromEntries(
          Object.entries((await read())?.jobs ?? {}).filter(([key]) => onIt.has(key)),
        );
        const saved = { savedAt: now(), schedule: { ...schedule, jobs: rows }, jobs };
        if (await write(saved)) savedSchedule = started;
      }),
    /** Keeps a job only while it is active and on the saved schedule; a closed one leaves. */
    async saveJob(work: JobWork, started: number): Promise<void> {
      const { businessId, id, status } = work.job;
      const key = jobKey(businessId, id);
      if (!(activeJobStatuses as readonly string[]).includes(status)) return leaveAt(key, started);
      await inLine(async () => {
        if (started < (savedJobs.get(key) ?? 0) || leftAfter(key, started)) return;
        const saved = await read();
        const onIt = saved?.schedule.jobs.some((j) => j.businessId === businessId && j.id === id);
        if (!saved || !onIt) return;
        const jobs = { ...saved.jobs, [key]: { savedAt: now(), work } };
        if (await write({ ...saved, jobs })) savedJobs.set(key, started);
      });
    },
    /** The API took the job's close or hand back: every answer read before now is old. */
    leave: (businessId: string, jobId: string) => leaveAt(jobKey(businessId, jobId), startRead()),
    /** A read that started at `started` says the job is gone. */
    jobGone: (businessId: string, jobId: string, started: number) =>
      leaveAt(jobKey(businessId, jobId), started),
    /** A schedule read that started at `started` says the person has no access: all of it goes. */
    async scheduleGone(started: number): Promise<void> {
      if (started < savedSchedule) return;
      leftAll = Math.max(leftAll, started);
      await inLine(read);
    },
    clear: () => inLine(clear),
  };
}

export type SavedReads = ReturnType<typeof createSavedReads>;

export interface Read<T> {
  value: T;
  /** True when it is the saved copy because the read found no network. */
  saved: boolean;
}

/** What a read does with its answer. */
interface Keeper<T> {
  keep: (value: T) => Promise<void>;
  gone: () => Promise<void>;
  saved: () => Promise<T | null>;
}

/** A read that keeps its good answer, and falls back to the saved copy with no network. */
async function readOrSaved<T>(result: ApiResult<T>, reads: Keeper<T>): Promise<Read<T>> {
  if (result.ok) {
    await reads.keep(result.value);
    return { value: result.value, saved: false };
  }
  const { code } = result.error;
  if (isGoneCode(code)) await reads.gone();
  const copy = code === "service_unavailable" ? await reads.saved() : null;
  if (copy === null) throw new ReadFailure(code);
  return { value: copy, saved: true };
}

export async function readSchedule(
  fetch: () => Promise<ApiResult<MySchedule>>,
  reads: SavedReads,
): Promise<Read<MySchedule>> {
  const started = reads.startRead();
  return readOrSaved(await fetch(), {
    keep: (schedule) => reads.saveSchedule(schedule, started),
    gone: () => reads.scheduleGone(started),
    saved: reads.schedule,
  });
}

export async function readJobWork(
  fetch: () => Promise<ApiResult<JobWork>>,
  reads: SavedReads,
  businessId: string,
  jobId: string,
): Promise<Read<JobWork>> {
  const started = reads.startRead();
  return readOrSaved(await fetch(), {
    keep: (work) => reads.saveJob(work, started),
    gone: () => reads.jobGone(businessId, jobId, started),
    saved: () => reads.job(businessId, jobId),
  });
}

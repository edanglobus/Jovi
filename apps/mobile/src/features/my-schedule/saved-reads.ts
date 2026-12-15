// The last good schedule and its jobs, kept per person on the phone (F15), shown when a read
// finds no network. They hold addresses and phones: secure store only, cleared on sign out.
// Spec: agent-os/specs/2026-12-15-0715-offline-moves
import {
  type ApiResult,
  getJobWork,
  getMySchedule,
  type JobWork,
  type MySchedule,
} from "@jovi/shared";
import { z } from "zod";

/** Storage key start; the person follows. */
export const SAVED_READS_KEY_PREFIX = "jovi.savedReads";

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

const savedSchema = z.object({
  schedule: getMySchedule.response.schema,
  jobs: z.record(z.string(), getJobWork.response.schema),
});
type Saved = { schedule: MySchedule; jobs: Record<string, JobWork> };

// secure-store keys allow only letters, digits, ".", "-" and "_".
const keyPart = (id: string) => id.replace(/[^A-Za-z0-9-]/g, "");

/** One saved copy per person. Reads that fail or hold broken data give nothing, never a crash. */
export function createSavedReads(storage: SavedReadsStorage, userId: string) {
  const storageKey = `${SAVED_READS_KEY_PREFIX}.${keyPart(userId)}`;

  const read = async (): Promise<Saved | null> => {
    try {
      const raw = await storage.getItem(storageKey);
      const parsed = savedSchema.safeParse(raw === null ? null : JSON.parse(raw));
      return parsed.success ? (parsed.data as Saved) : null;
    } catch {
      return null;
    }
  };
  // A failed write keeps the last copy: the screen already shows the fresh answer.
  const write = async (saved: Saved) => {
    try {
      await storage.setItem(storageKey, JSON.stringify(saved));
    } catch {
      // Nothing to show: the next good read tries again.
    }
  };

  return {
    schedule: async (): Promise<MySchedule | null> => (await read())?.schedule ?? null,
    job: async (businessId: string, jobId: string): Promise<JobWork | null> =>
      (await read())?.jobs[jobKey(businessId, jobId)] ?? null,
    /** Keeps the schedule and the saved jobs still on it. */
    async saveSchedule(schedule: MySchedule) {
      const onIt = new Set(schedule.jobs.map((job) => jobKey(job.businessId, job.id)));
      const jobs = Object.fromEntries(
        Object.entries((await read())?.jobs ?? {}).filter(([key]) => onIt.has(key)),
      );
      await write({ schedule, jobs });
    },
    /** Keeps a job only when it is on the saved schedule. */
    async saveJob(work: JobWork) {
      const saved = await read();
      const { businessId, id } = work.job;
      const onIt = saved?.schedule.jobs.some((j) => j.businessId === businessId && j.id === id);
      if (!saved || !onIt) return;
      await write({ ...saved, jobs: { ...saved.jobs, [jobKey(businessId, id)]: work } });
    },
    clear: () => storage.removeItem(storageKey).catch(() => undefined),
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

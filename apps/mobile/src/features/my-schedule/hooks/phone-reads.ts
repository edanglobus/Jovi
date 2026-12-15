// The saved reads (../saved-reads.ts) on the device: one per person in secure storage, cleared
// when that person signs out or someone else signs in. Spec: agent-os/specs/2026-12-15-0715-offline-moves
import { getJobWork, getMySchedule, type JobWork, type MySchedule } from "@jovi/shared";
import { ApiFailure, api, deviceStorage, sessionStore } from "../../auth";
import {
  createSavedReads,
  type Read,
  ReadFailure,
  readJobWork,
  readSchedule,
  type SavedReads,
} from "../saved-reads";

const reads = new Map<string, SavedReads>();

function readsFor(userId: string): SavedReads {
  let saved = reads.get(userId);
  if (!saved) {
    saved = createSavedReads(deviceStorage, userId);
    reads.set(userId, saved);
  }
  return saved;
}

const userNow = (): string | null => {
  const state = sessionStore.state();
  return state.status === "signed_in" ? state.session.userId : null;
};

// The person before: their saved addresses and phones go once they are no longer signed in.
let lastUser: string | null = null;
sessionStore.subscribe(() => {
  if (sessionStore.state().status === "loading") return;
  const now = userNow();
  if (lastUser && lastUser !== now) void readsFor(lastUser).clear();
  lastUser = now;
});

/** TanStack Query reads failures from ApiFailure throws. */
async function asQuery<T>(read: () => Promise<Read<T>>): Promise<Read<T>> {
  try {
    return await read();
  } catch (error) {
    throw error instanceof ReadFailure ? new ApiFailure(error.code) : error;
  }
}

/** This week's schedule, or the saved copy with no network. */
export const readMySchedule = (userId: string): Promise<Read<MySchedule>> =>
  asQuery(() => readSchedule(() => api.call(getMySchedule, { query: {} }), readsFor(userId)));

/** A job's work, or its saved copy with no network when it is on the saved schedule. */
export const readSavedJobWork = (
  userId: string,
  businessId: string,
  jobId: string,
): Promise<Read<JobWork>> =>
  asQuery(() =>
    readJobWork(
      () => api.call(getJobWork, { params: { jobId }, query: { businessId } }),
      readsFor(userId),
      businessId,
      jobId,
    ),
  );

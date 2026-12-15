// The saved reads (../saved-reads.ts) on the device: one per person in secure storage. Those of
// anyone not signed in go at start once the session loads, at every session change, and on sign
// out, which waits for it. Spec: agent-os/specs/2026-12-15-0715-offline-moves
import { getJobWork, getMySchedule, type JobWork, type MySchedule } from "@jovi/shared";
import { ApiFailure, api, deviceStorage, onSignOut, sessionStore } from "../../auth";
import {
  clearSavedReadsExcept,
  createSavedReads,
  type Read,
  ReadFailure,
  readJobWork,
  readSchedule,
  type SavedReads,
  watchSavedReads,
} from "../saved-reads";

// One per signed-in person; the one before goes from memory once someone else signs in.
const reads = new Map<string, SavedReads>();

function readsFor(userId: string): SavedReads {
  let saved = reads.get(userId);
  if (!saved) {
    reads.clear();
    // A read still in flight at sign out (or a switch to someone else) saves nothing.
    const stillSignedIn = () => {
      const state = sessionStore.state();
      return state.status === "signed_in" && state.session.userId === userId;
    };
    saved = createSavedReads(deviceStorage, userId, Date.now, stillSignedIn);
    reads.set(userId, saved);
  }
  return saved;
}

watchSavedReads(deviceStorage, sessionStore);
onSignOut(() => clearSavedReadsExcept(deviceStorage, null));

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

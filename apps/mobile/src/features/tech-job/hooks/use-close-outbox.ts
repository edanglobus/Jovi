// The action queue (F15) wired to the device: one per signed-in person, sent in rounds when the
// tabs open, when the app comes back, and every 30 s while something waits. Rules live in
// ../close-outbox.ts. Specs: agent-os/specs/2026-12-14-2020-tech-offline, 2026-12-15-0715-offline-moves,
// 2026-12-15-1510-photo-shrink, 2026-12-23-0008-contact-ends-at-close
import {
  closeJob,
  finishAttachmentUpload,
  getJobWork,
  moveJobStatus,
  startAttachmentUpload,
} from "@jovi/shared";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { api, deviceStorage, sessionStore, useSignedIn } from "../../auth";
import type { WaitingJobs } from "../../job-steps";
import { dropEarlierRow, leaveSavedReads } from "../../my-schedule";
import { type PhotoDevice, photoDeviceFor, removeKeptPhotos } from "../../photos";
import { onAccountWipe, setUnsentSource, setWaitingCount } from "../../shell";
import {
  type ActionQueue,
  createActionQueue,
  createActionRounds,
  dropUnsent,
  type JobLeft,
  queueSummary,
  type Round,
  readAllUnsent,
  readUnsent,
  type SavedAction,
  tidyPhotos,
  wipeActions,
} from "../close-outbox";
import { dropHeldJob, workKey } from "../moved-job";

/** How often a round runs while the app is open and something waits. */
export const OUTBOX_RETRY_MS = 30_000;

type Queue = ActionQueue & {
  rounds: ReturnType<typeof createActionRounds>;
  /** Null on a build without the shrinker: no photo is saved, and any listed one waits. */
  device: PhotoDevice | null;
  /** Takes a closed job out of this person's saved copy. */
  jobLeft: JobLeft;
};

// One queue per person until the app closes, so every screen sees the same list and rounds never
// overlap. Kept when someone else signs in: a call still on its way saves through it, and with a
// second queue for the same person each would write over the other's list (B697).
const queues = new Map<string, Queue>();

// At module load: a mark left by a crash is wiped at app start with no one signed in (B324).
onAccountWipe((userId) =>
  wipeActions(userId, {
    storage: deviceStorage,
    queue: queues.get(userId) ?? null,
    removePhotos: removeKeptPhotos,
  }),
);

function queueFor(userId: string): Queue {
  let queue = queues.get(userId);
  if (!queue) {
    const store = createActionQueue(deviceStorage, userId);
    const device = photoDeviceFor(userId);
    // api.call sends the token signed in now: a round stops once that is someone else.
    const isOwner = () => {
      const state = sessionStore.state();
      return state.status === "signed_in" && state.session.userId === userId;
    };
    const jobLeft: JobLeft = (businessId, jobId) => leaveSavedReads(userId, businessId, jobId);
    // The move route takes no Idempotency-Key yet. The same status again answers moved, but a
    // move the job is already past answers 409: the round reads the job again to tell.
    const rounds = createActionRounds(
      store,
      {
        move: (saved) =>
          api.call(moveJobStatus, { params: { jobId: saved.jobId }, body: saved.body }),
        readJob: (saved) =>
          api.call(getJobWork, {
            params: { jobId: saved.jobId },
            query: { businessId: saved.businessId },
          }),
        close: (saved) =>
          api.call(closeJob, {
            params: { jobId: saved.jobId },
            body: saved.body,
            idempotencyKey: saved.key,
          }),
        jobLeft,
      },
      isOwner,
      device
        ? {
            device,
            start: (body) => api.call(startAttachmentUpload, { body }),
            finish: ({ attachmentId, businessId }) =>
              api.call(finishAttachmentUpload, { params: { attachmentId }, body: { businessId } }),
          }
        : undefined,
    );
    queue = { ...store, rounds, device, jobLeft };
    queues.set(userId, queue);
    // Load the saved list, so screens show it at once, and delete the photos it does not name.
    void store.list().catch(() => undefined);
    void tidyPhotos(store, device).catch(() => undefined);
  }
  return queue;
}

/**
 * A close the API took: the held job leaves its page and My schedule (8.6), then everything reads
 * again, as lists and history pages hold its customer too.
 */
export async function afterClose(
  closed: { businessId: string; jobId: string }[],
  queryClient: QueryClient,
): Promise<void> {
  for (const { businessId, jobId } of closed) dropHeldJob(queryClient, workKey(businessId, jobId));
  for (const { businessId, jobId } of closed) await dropEarlierRow(queryClient, businessId, jobId);
  // Not awaited: the close must not stay busy for slow reads.
  void queryClient.invalidateQueries();
}

/** What a round landed: a close as above; a move makes the job, offers and balance read again. */
export function afterRound({ moved, closed }: Round, queryClient: QueryClient) {
  if (closed.length > 0) void afterClose(closed, queryClient);
  else if (moved.length > 0) void queryClient.invalidateQueries();
}

/** Sends what waits, then `afterRound`. */
export function sendRound(queue: Queue, queryClient: QueryClient) {
  void queue.rounds.run().then((round) => afterRound(round, queryClient));
}

const noItems: SavedAction[] = [];
const noSubscribe = () => () => undefined;

/**
 * The signed-in person's queue, its current list, whether it was read and how many entries can't be
 * read; null signed out.
 */
export function useCloseOutbox(): {
  outbox: Queue;
  items: SavedAction[];
  ready: boolean;
  broken: number;
} | null {
  const userId = useSignedIn()?.userId ?? null;
  const outbox = userId ? queueFor(userId) : null;
  const items = useSyncExternalStore(
    outbox ? outbox.subscribe : noSubscribe,
    outbox ? outbox.snapshot : () => noItems,
  );
  return outbox ? { outbox, items, ready: outbox.isReady(), broken: outbox.brokenCount() } : null;
}

const NOT_KNOWN: WaitingJobs = { has: () => true };

/**
 * The jobs with a step or a close still on this phone: the board and the schedule show them where they were. Until the
 * list was read any job may be one, as on the job page (`jobCloseState`).
 */
export function useWaitingJobs(): WaitingJobs {
  const queue = useCloseOutbox();
  const items = queue?.items ?? noItems;
  const jobs = useMemo(() => new Set(items.map(({ jobId }) => jobId)), [items]);
  return queue && !queue.ready ? NOT_KNOWN : jobs;
}

/** Runs the send rounds while the tabs are open (mounted once, in the tabs layout). */
export function useOutboxRounds() {
  const queryClient = useQueryClient();
  const userId = useSignedIn()?.userId ?? null;

  useEffect(() => {
    if (!userId) return;
    const queue = queueFor(userId);
    // The offline bar on every tab counts what waits.
    const count = (items: SavedAction[]) => setWaitingCount(queueSummary(items).waiting);
    count(queue.snapshot());
    const stopCount = queue.subscribe(count);
    // Sign out warns while changes wait, and may drop them (B243).
    setUnsentSource({
      read: () => readUnsent(queue),
      drop: () => dropUnsent(queue, queue.device),
      tidy: () => tidyPhotos(queue, queue.device),
      readAll: () => readAllUnsent(queue),
    });
    const run = () => sendRound(queue, queryClient);
    run();
    const onState = AppState.addEventListener("change", (state) => {
      if (state === "active") run();
    });
    const timer = setInterval(() => {
      const waiting = queue.snapshot().some((s) => s.notSent === null);
      if (waiting && AppState.currentState === "active") run();
    }, OUTBOX_RETRY_MS);
    return () => {
      stopCount();
      setWaitingCount(0);
      setUnsentSource(null);
      onState.remove();
      clearInterval(timer);
    };
  }, [userId, queryClient]);
}

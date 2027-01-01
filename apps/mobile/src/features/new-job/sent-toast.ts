// The toast New job and Add a job leave for the tabs: one at a time. "Job sent" (B79) is gone after 4 s and its
// Undo (B233) pulls the offers back; "Added for ..." (B436) takes the job away again. The API decides.
// Specs: agent-os/specs/2026-12-18-1600-undo-job-sent, 2026-12-18-2100-undo-toast-fixes,
// 2026-12-24-0600-phone-tech-adds-job
import { type ApiResult, pullBackJob, UNDO_ADD_SECONDS, undoOwnJob } from "@jovi/shared";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { errorMessage, t } from "../../i18n";
import { sentToastText } from "./dispatch-flow";
import { justSent } from "./just-sent";

const SHOW_MS = 4000;
const ADDED_SHOW_MS = UNDO_ADD_SECONDS * 1000;

/** ready: Undo can be tapped; sending: Undo is on its way; null: no Undo (its answer shows). */
export type UndoState = "ready" | "sending" | null;
export interface SentToastView {
  text: string;
  undo: UndoState;
}

/** `api.call` for the two routes Undo sends; tests pass a fake. */
export type UndoCall = (
  route: typeof pullBackJob | typeof undoOwnJob,
  input: { params: { jobId: string }; body: { businessId: string } },
) => Promise<ApiResult<unknown>>;

export interface UndoDeps {
  call: UndoCall;
  /** Read the views that show the job again, so the job shows under Needs a tech (B250). */
  rereads: readonly ((businessId: string) => Promise<unknown>)[];
}

interface SentJob {
  jobId: string;
  businessId: string;
}
/** What Undo of the shown job sends, and what the toast says to its answer; null: it goes. */
interface Shown extends SentJob {
  route: typeof pullBackJob | typeof undoOwnJob;
  showMs: number;
  undone(): Promise<SentToastView | null>;
  failed(error: { code: string; message: string }): SentToastView;
}

const isOffline = (error: { code: string }) => error.code === "service_unavailable";
const failureText = (error: { code: string; message: string }) =>
  isOffline(error) ? t("newJob.offline.short") : errorMessage(error);

/** The check goes before good news, not before "No connection" with its Undo still there. */
export const isGoodNews = (view: SentToastView): boolean =>
  view.undo !== null && view.text !== t("newJob.offline.short");

/** Only these keys: reading every query again would measure an offer's distance again too. */
export const readAgain = (
  client: Pick<QueryClient, "invalidateQueries">,
  keys: readonly ((businessId: string) => QueryKey)[],
): UndoDeps["rereads"] =>
  keys.map((keyOf) => (businessId) => client.invalidateQueries({ queryKey: keyOf(businessId) }));

export function createSentToast() {
  let view: SentToastView | null = null;
  /** The job the toast is for; a new show replaces it, and an older Undo answer is dropped. */
  let job: Shown | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const listeners = new Set<() => void>();
  const tell = () => {
    for (const listener of listeners) listener();
  };
  const set = (next: SentToastView | null) => {
    view = next;
    // With no Undo left, what was typed is not held any longer.
    if (!next?.undo) job = null;
    tell();
  };
  // Never hides while Undo is on its way: its answer decides.
  const hideLater = (ms: number) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      if (view?.undo !== "sending") set(null);
    }, ms);
  };
  const open = (shown: Shown, text: string) => {
    job = shown;
    set({ text, undo: "ready" });
    hideLater(shown.showMs);
  };

  return {
    /** Offers went out to `count` techs for this job; `name`: the only one who got it. */
    show(count: number, { name, ...sent }: SentJob & { name?: string | null }) {
      justSent.set({ jobId: sent.jobId, name: name ?? null });
      const shown: Shown = {
        ...sent,
        route: pullBackJob,
        showMs: SHOW_MS,
        undone: async () => {
          justSent.set(null);
          return null;
        },
        failed: (error) => ({ text: failureText(error), undo: null }),
      };
      open(shown, sentToastText(count, name));
    },
    /** A tech added a job for `name`. `onUndone` cleans the phone and says if what they typed is back. */
    showAdded(added: SentJob & { name: string; onUndone: () => Promise<boolean> }) {
      const { name, onUndone, ...sent } = added;
      const shown: Shown = {
        ...sent,
        route: undoOwnJob,
        showMs: ADDED_SHOW_MS,
        undone: async () => ({
          text: t((await onUndone()) ? "addJob.undoneKept" : "addJob.undone"),
          undo: null,
        }),
        failed: (error) =>
          error.code === "undo_too_late"
            ? { text: t("addJob.undoTooLate", { name }), undo: null }
            : // Nobody answered, so it may still be in time: the API decides.
              { text: failureText(error), undo: isOffline(error) ? "ready" : null },
      };
      open(shown, t("addJob.added", { name }));
    },
    /** The person leaves: nothing of theirs shows or is held for the next one. */
    clear() {
      if (timer) clearTimeout(timer);
      justSent.set(null);
      set(null);
    },
    read: (): SentToastView | null => view,
    listen(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Undo: sent once; 200 reads the lists again, a failure shows why. */
    async undo({ call, rereads }: UndoDeps): Promise<void> {
      const mine = job;
      if (!mine || view?.undo !== "ready") return;
      set({ ...view, undo: "sending" });
      const result = await call(mine.route, {
        params: { jobId: mine.jobId },
        body: { businessId: mine.businessId },
      });
      let next: SentToastView | null;
      if (result.ok) {
        next = await mine.undone();
        // The job is already pulled back: a failed reread must not keep the toast (B252). The
        // views read again on their own refresh.
        await Promise.allSettled(rereads.map(async (reread) => reread(mine.businessId)));
      } else next = mine.failed(result.error);
      if (job !== mine) return;
      set(next);
      hideLater(next?.undo ? mine.showMs : SHOW_MS);
    },
  };
}

export const sentToast = createSentToast();

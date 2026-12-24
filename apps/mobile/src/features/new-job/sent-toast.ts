// The "Job sent" toast New job leaves for Today (B79): one at a time, gone after 4 s. Its Undo
// (B233) pulls the offers back with `pullBackJob`; the API decides what that means.
// Specs: agent-os/specs/2026-12-18-1600-undo-job-sent, 2026-12-18-2100-undo-toast-fixes
import { type ApiResult, pullBackJob } from "@jovi/shared";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { errorMessage, t } from "../../i18n";
import { sentToastText } from "./dispatch-flow";

const SHOW_MS = 4000;

/** ready: Undo can be tapped; sending: Undo is on its way; null: no Undo (its answer shows). */
export type UndoState = "ready" | "sending" | null;
export interface SentToastView {
  text: string;
  undo: UndoState;
}

/** `api.call` for `pullBackJob`; tests pass a fake. */
export type UndoCall = (
  route: typeof pullBackJob,
  input: { params: { jobId: string }; body: { businessId: string } },
) => Promise<ApiResult<unknown>>;

export interface UndoDeps {
  call: UndoCall;
  /** Read the views that show the job again, so the job shows under Needs a tech (B250). */
  rereads: readonly ((businessId: string) => Promise<unknown>)[];
}

/** Only these keys: reading every query again would measure an offer's distance again too. */
export const readAgain = (
  client: Pick<QueryClient, "invalidateQueries">,
  keys: readonly ((businessId: string) => QueryKey)[],
): UndoDeps["rereads"] =>
  keys.map((keyOf) => (businessId) => client.invalidateQueries({ queryKey: keyOf(businessId) }));

export function createSentToast() {
  let view: SentToastView | null = null;
  /** The job the toast is for; a new show replaces it, and an older Undo answer is dropped. */
  let job: { jobId: string; businessId: string } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const listeners = new Set<() => void>();
  const tell = () => {
    for (const listener of listeners) listener();
  };
  const set = (next: SentToastView | null) => {
    view = next;
    tell();
  };
  // Never hides while Undo is on its way: its answer decides.
  const hideLater = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      if (view?.undo !== "sending") set(null);
    }, SHOW_MS);
  };

  return {
    /** Offers went out to `count` techs for this job. */
    show(count: number, sent: { jobId: string; businessId: string }) {
      job = sent;
      set({ text: sentToastText(count), undo: "ready" });
      hideLater();
    },
    read: (): SentToastView | null => view,
    listen(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Undo: sent once; 200 hides the toast and reads Today again, a failure shows why. */
    async undo({ call, rereads }: UndoDeps): Promise<void> {
      const mine = job;
      if (!mine || view?.undo !== "ready") return;
      set({ ...view, undo: "sending" });
      const result = await call(pullBackJob, {
        params: { jobId: mine.jobId },
        body: { businessId: mine.businessId },
      });
      // The job is already pulled back: a failed reread must not keep the toast (B252). The
      // views read again on their own refresh.
      if (result.ok)
        await Promise.allSettled(rereads.map(async (reread) => reread(mine.businessId)));
      if (job !== mine) return;
      if (result.ok) {
        if (timer) clearTimeout(timer);
        set(null);
        return;
      }
      const text =
        result.error.code === "service_unavailable"
          ? t("newJob.offline.short")
          : errorMessage(result.error);
      set({ text, undo: null });
      hideLater();
    },
  };
}

export const sentToast = createSentToast();

// The owner cancels a job from Today (B220): what Job actions and the reason sheet show, the body
// sent to B108's route and what each answer means. The sheets only draw this.
// Spec: agent-os/specs/2026-12-15-1805-cancel-taken-job-app
import { type ApiResult, type BoardJob, type CallInput, cancelJob, statusWord } from "@jovi/shared";
import { personName, t } from "../../i18n";
import type { RowKind } from "./board";

/** With a tech and Later today rows open Job actions; Needs you cards and Closed rows don't. */
export const opensJobActions = (kind: RowKind): boolean =>
  kind === "inProgress" || kind === "later";

// Not "Removed person": an erased person's open jobs go back to new (B232, B283 out of scope).
const techWords = (job: BoardJob) => job.techName ?? t("board.someone");

/** Job actions: "{job type} · {tech}", the status, and Cancel job when the person may (display only). */
export function jobActions(
  job: BoardJob,
  businessId: string,
  businesses: Readonly<Record<string, readonly string[]>>,
) {
  const mayCancel = businesses[businessId]?.includes("job.cancel") ?? false;
  return {
    title: job.techId
      ? t("board.actions.title", { jobType: job.jobType.name, tech: personName(job.techName) })
      : job.jobType.name,
    status: t(`status.${statusWord(job.status)}`),
    cancel: mayCancel
      ? { title: t("board.actions.cancel"), subtitle: t("board.actions.cancelHint") }
      : null,
  };
}

/**
 * iOS can't show a Modal while another is closing and may drop it: hold the item until the first
 * Modal's onDismiss. Android has no onDismiss and opens the second Modal fine, so open it now.
 */
export function sheetHandoff<T>(os: string) {
  let waiting: T | null = null;
  return {
    hand(item: T, open: (item: T) => void) {
      if (os === "ios") waiting = item;
      else open(item);
    },
    dismissed(open: (item: T) => void) {
      const item = waiting;
      waiting = null;
      if (item !== null) open(item);
    },
  };
}

export const CANCEL_REASONS = [
  { value: "customer_canceled", label: "board.cancel.reason.customerCanceled" },
  { value: "customer_not_there", label: "board.cancel.reason.customerNotThere" },
  { value: "price_too_high", label: "board.cancel.reason.priceTooHigh" },
  { value: "something_else", label: "board.cancel.reason.somethingElse" },
] as const;

export type CancelChoice = (typeof CANCEL_REASONS)[number]["value"];

/** The note field takes at most this many characters, so choice + note stays under 300 (B108). */
export const CANCEL_NOTE_MAX = 250;

/** The reason sheet always opens on the first choice with an empty note. */
export const cancelSheetStart = (): { choice: CancelChoice; note: string } => ({
  choice: CANCEL_REASONS[0].value,
  note: "",
});

/** The choice's words, then ": note" when the trimmed note is not empty. */
export function cancelReason(choice: CancelChoice, note: string): string {
  const picked = CANCEL_REASONS.find((reason) => reason.value === choice) ?? CANCEL_REASONS[0];
  const words = t(picked.label);
  const trimmed = note.trim().slice(0, CANCEL_NOTE_MAX);
  return trimmed ? t("board.cancel.reasonWithNote", { choice: words, note: trimmed }) : words;
}

export const toCancelInput = (
  businessId: string,
  jobId: string,
  reason: string,
): CallInput<typeof cancelJob> => ({ params: { jobId }, body: { businessId, reason } });

/** "{tech} is told the job was canceled." only when someone else has the job. */
export const cancelHint = (job: BoardJob, userId: string): string | null =>
  job.techId && job.techId !== userId ? t("board.cancel.techTold", { tech: techWords(job) }) : null;

export type CancelOutcome =
  | { kind: "canceled"; techNotified: boolean; closes: true; line: string }
  | { kind: "gone"; closes: true; line: string }
  | { kind: "done" | "refused" | "offline" | "failed"; closes: false; text: string }
  | { kind: "kept"; closes: true }
  /** A send is already on its way. */
  | { kind: "busy" }
  /** The sheet closed: nothing left to send again. */
  | { kind: "closed" };

type CancelAnswer = ApiResult<{ techNotified: boolean }>;

/** What an answer means for the sheet; `reread`: the board must be read again. */
function cancelOutcome(
  job: BoardJob,
  answer: CancelAnswer,
): { outcome: CancelOutcome; reread: boolean } {
  if (answer.ok) {
    const { techNotified } = answer.value;
    const line = techNotified
      ? t("board.cancel.doneTold", { tech: techWords(job) })
      : t("board.cancel.done");
    return { outcome: { kind: "canceled", techNotified, closes: true, line }, reread: true };
  }
  switch (answer.error.code) {
    case "illegal_status_change":
      return {
        outcome: { kind: "done", closes: false, text: t("board.cancel.alreadyDone") },
        reread: true,
      };
    case "not_found":
      return {
        outcome: { kind: "gone", closes: true, line: t("board.cancel.gone") },
        reread: true,
      };
    case "permission_denied":
      return {
        outcome: { kind: "refused", closes: false, text: t("board.cancel.refused") },
        reread: true,
      };
    case "service_unavailable":
      return {
        outcome: { kind: "offline", closes: false, text: t("board.cancel.offline") },
        reread: false,
      };
    default:
      return {
        outcome: { kind: "failed", closes: false, text: t("board.cancel.failed") },
        reread: false,
      };
  }
}

type Call = (route: typeof cancelJob, input: CallInput<typeof cancelJob>) => Promise<CancelAnswer>;

/**
 * One reason sheet's sends. Offline and failed keep the body only to send it again from the card;
 * keep() (the sheet closes) drops it. Nothing is logged, nothing is queued for later.
 */
export function cancelFlow(deps: {
  businessId: string;
  job: BoardJob;
  call: Call;
  reread: () => Promise<unknown>;
}) {
  let busy = false;
  let last: CallInput<typeof cancelJob> | null = null;

  async function run(input: CallInput<typeof cancelJob>): Promise<CancelOutcome> {
    if (busy) return { kind: "busy" };
    busy = true;
    try {
      let answer: CancelAnswer;
      try {
        answer = await deps.call(cancelJob, input);
      } catch {
        answer = { ok: false, error: { code: "internal_error", message: "" } };
      }
      const { outcome, reread } = cancelOutcome(deps.job, answer);
      last = outcome.kind === "offline" || outcome.kind === "failed" ? input : null;
      if (reread) await deps.reread();
      return outcome;
    } finally {
      busy = false;
    }
  }

  return {
    send: (choice: CancelChoice, note: string) =>
      run(toCancelInput(deps.businessId, deps.job.id, cancelReason(choice, note))),
    /** Try again / Check connection: the same body as the last send. */
    again: async (): Promise<CancelOutcome> => (last ? run(last) : { kind: "closed" }),
    /** Keep the job, the backdrop and back: refused while a send is on its way (it can't be undone). */
    keep: (): CancelOutcome => {
      if (busy) return { kind: "busy" };
      last = null;
      return { kind: "kept", closes: true };
    },
  };
}

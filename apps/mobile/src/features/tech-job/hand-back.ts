// Give job back (B115): the Reason prompt and its states (design job-flow and states-job-flow,
// "Cancel job"). The screen is thin; what it shows and sends is decided here. A hand-back needs
// the server's yes, so it is never saved for later (F15).
// Spec: agent-os/specs/2026-12-15-1025-hand-back
import {
  type ApiResult,
  type CallInput,
  cleanLines,
  handBackJob,
  MAX_HAND_BACK_REASON,
} from "@jovi/shared";
import { t } from "../../i18n";

import type { JobLeft } from "./close-outbox";

export type HandBackChoice = "late" | "vehicle" | "other";

/** The quick choices, in order. One place to change them; their words live in en.ts. */
export const HAND_BACK_REASONS = [
  { value: "late", label: "techJob.handBack.reason.late", needsNote: false },
  { value: "vehicle", label: "techJob.handBack.reason.vehicle", needsNote: false },
  { value: "other", label: "techJob.handBack.reason.other", needsNote: true },
] as const satisfies readonly {
  value: HandBackChoice;
  label: `techJob.handBack.reason.${string}`;
  needsNote: boolean;
}[];

/** The longest note that still fits the reason after "<choice>: ". */
export const noteMaxLength = (choice: HandBackChoice | null): number => {
  const reason = HAND_BACK_REASONS.find((one) => one.value === choice);
  if (!reason || reason.needsNote) return MAX_HAND_BACK_REASON;
  return MAX_HAND_BACK_REASON - t(reason.label).length - 2;
};

/**
 * The reason sent: the choice's words, then ": " and the note when there is one. "Something
 * else" sends the note alone and needs one. Null when nothing can be sent.
 */
export function handBackReason(choice: HandBackChoice | null, note: string): string | null {
  const reason = HAND_BACK_REASONS.find((one) => one.value === choice);
  if (!reason) return null;
  const typed = cleanLines(note);
  if (reason.needsNote) return typed === "" ? null : typed;
  const words = t(reason.label);
  return typed === "" ? words : `${words}: ${typed}`;
}

export type HandBackOutcome =
  /** Give back pressed with no choice: the "No reason selected" card. */
  | { kind: "empty"; text: string }
  /** "Something else" with no note: nothing is sent. */
  | { kind: "needs_note" }
  /** A send is running; a second press does nothing. */
  | { kind: "busy" }
  | { kind: "given_back"; home: "/today"; note: string }
  /** 404 or 409: the job moved or is no longer the tech's. The job was read again. */
  | { kind: "reload" }
  | { kind: "offline" }
  | { kind: "failed"; text: string };

type Call = (
  route: typeof handBackJob,
  input: CallInput<typeof handBackJob>,
) => Promise<ApiResult<undefined>>;

/**
 * One visit of the hand-back screen. The Idempotency-Key is made at the first send and kept
 * while the reason stays the same, so Try again gives the job back once.
 */
export function handBackFlow(deps: {
  businessId: string;
  jobId: string;
  call: Call;
  newKey: () => string;
  reread: () => Promise<void>;
  jobLeft?: JobLeft;
}) {
  // Guards a second press before React shows the hook's `sending`; not a second screen state.
  let running = false;
  let sent: { key: string; reason: string } | null = null;

  async function give(choice: HandBackChoice | null, note: string): Promise<HandBackOutcome> {
    if (running) return { kind: "busy" };
    if (choice === null) return { kind: "empty", text: t("techJob.handBack.empty.title") };
    const reason = handBackReason(choice, note);
    if (reason === null) return { kind: "needs_note" };
    const key = sent?.reason === reason ? sent.key : deps.newKey();
    sent = { key, reason };
    running = true;
    try {
      const answer = await deps.call(handBackJob, {
        params: { jobId: deps.jobId },
        body: { businessId: deps.businessId, reason },
        idempotencyKey: key,
      });
      return await outcomeOf(answer);
    } finally {
      running = false;
    }
  }

  async function outcomeOf(answer: ApiResult<undefined>): Promise<HandBackOutcome> {
    if (answer.ok) {
      await deps.jobLeft?.(deps.businessId, deps.jobId);
      return { kind: "given_back", home: "/today", note: t("techJob.handBack.done") };
    }
    switch (answer.error.code) {
      case "not_found":
      case "illegal_status_change":
        await deps.reread();
        return { kind: "reload" };
      case "service_unavailable":
        return { kind: "offline" };
      default:
        return { kind: "failed", text: t("techJob.handBack.error.title") };
    }
  }

  return { give };
}

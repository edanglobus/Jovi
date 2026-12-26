// Delete my account (B324): the steps both apps share. Read what the delete does, type DELETE, ask
// for the emailed code, delete with it, then log out. The API decides; this keeps one call at a time
// and says what the answer means. Words are each app's own, so a message is a key here.
// Spec: agent-os/specs/2026-12-22-2300-delete-account-screens
import { SMS_RESEND_SECONDS } from "../constants/limits";
import type { ApiClient, ApiResult } from "../contract/client";
import {
  type AccountDeletion,
  deleteMyAccount,
  getAccountDeletion,
  requestAccountDeletionCode,
} from "../contract/identity";
import { codeDigits } from "./login";

/** What the person types to go on. Not translated: the screen's words name it. */
const DELETE_WORD = "DELETE";

export type DeleteAccountMessage =
  | "send_limited"
  | "send_failed"
  | "no_login_email"
  /** The read before the delete, or the phone's own check, failed: nothing was sent. */
  | "check_failed"
  /** Something new closes or blocks: step 1 shows again. */
  | "changed"
  | "code_wrong"
  | "delete_limited"
  | "delete_failed"
  | "log_out_failed";

export interface DeleteAccountState {
  step: "closed" | "loading" | "failed" | "check" | "code" | "deleted" | "stopped";
  /** What step 1 shows; null until it is read. */
  deletion: AccountDeletion | null;
  word: string;
  /** The login email the code goes to. */
  email: string;
  digits: string;
  message: DeleteAccountMessage | null;
  /** A delete was sent and we don't know if it worked. */
  unknown: boolean;
  busy: "send" | "delete" | "log_out" | null;
  /** Seconds until a new code may be asked for; 0 when it may. */
  resendIn: number;
}

export interface DeleteAccountDeps {
  api: Pick<ApiClient, "call">;
  email: () => string;
  now: () => Date;
  /** Ends the session on this device; throws when it can't. */
  logOut: () => Promise<void>;
  /** False once someone else, or no one, is signed in: then nothing more is sent. */
  isSamePerson?: () => boolean;
  /** Runs right before the delete is sent: "stop" sends nothing, "failed" shows Try again. */
  beforeDelete?: () => Promise<"go" | "stop" | "failed">;
  /** Every answer of the code request and the delete, also one that lands late. */
  onAnswer?: (call: "code" | "delete", answer: ApiResult<unknown>) => Promise<void>;
}

const start = {
  step: "closed",
  deletion: null,
  word: "",
  digits: "",
  message: null,
  unknown: false,
  busy: null,
} as const satisfies Partial<DeleteAccountState>;

/** Spaces around it and its case don't count. */
export const isDeleteWord = (typed: string): boolean => typed.trim().toUpperCase() === DELETE_WORD;

type Refusal = Extract<ApiResult<unknown>, { ok: false }>;
const sessionIsOver = ({ status, error }: Refusal) =>
  status === 401 || error.code === "session_ended";

/** True when the API may have done the work: no answer, a 5xx, or a 200 we could not read. */
export const mayHaveWorked = ({ status, error, isUnsent }: Refusal): boolean =>
  // The client's own check failed: nothing was sent.
  !isUnsent &&
  error.code !== "validation_failed" &&
  (status === undefined || status < 400 || status >= 500);

/** True when a business closes now and did not when the person read step 1. */
function closesMore(before: AccountDeletion | null, now: AccountDeletion): boolean {
  const known = new Set(before?.businesses.filter((b) => b.closes).map((b) => b.businessId));
  return now.businesses.some((b) => b.closes && !known.has(b.businessId));
}

/** A call or a step of the app that throws (a locked keychain) must not leave the flow busy. */
const orElse = <T>(work: () => Promise<T>, otherwise: T): Promise<T> =>
  (async () => work())().catch(() => otherwise);

/** The same as no network: we don't know what came of it. */
const noAnswer: Refusal = {
  ok: false,
  error: { code: "service_unavailable", message: "The call failed" },
};

export function createDeleteAccountSteps(deps: DeleteAccountDeps) {
  let state: Omit<DeleteAccountState, "email" | "resendIn"> = { ...start };
  let resendAt = 0;
  /** One up at each open and close, so an answer asked before is known as late. */
  let run = 0;
  const listeners = new Set<() => void>();
  const isSamePerson = deps.isSamePerson ?? (() => true);

  const set = (next: Partial<typeof state>) => {
    state = { ...state, ...next };
    for (const listener of listeners) listener();
  };
  const waitToResend = (seconds: number) => {
    resendAt = deps.now().getTime() + seconds * 1000;
  };
  const resendIn = () => Math.max(0, Math.ceil((resendAt - deps.now().getTime()) / 1000));
  const stop = () => set({ ...start, step: "stopped" });
  /** The session is someone else's or gone: the flow ends, and its own screen shows log in. */
  const isOver = (answer: ApiResult<unknown>) =>
    !isSamePerson() || (!answer.ok && sessionIsOver(answer));

  /** Reads step 1 fresh and shows it. */
  async function check(next: Partial<typeof state> = {}) {
    if (!isSamePerson()) return stop();
    run += 1;
    const asked = run;
    set({ ...start, step: "loading", ...next });
    const answer = await orElse(() => deps.api.call(getAccountDeletion, {}), noAnswer);
    if (asked !== run) return;
    if (isOver(answer)) return stop();
    if (answer.ok) set({ step: "check", deletion: answer.value });
    else set({ step: "failed" });
  }

  function sendRefused({ error }: Refusal) {
    if (error.code === "resend_too_soon") {
      // A code went out under 30 s ago: it is in the inbox.
      waitToResend(SMS_RESEND_SECONDS);
      return set({ step: "code", busy: null });
    }
    if (error.code === "no_login_email") return set({ busy: null, message: "no_login_email" });
    const message = error.code === "rate_limited" ? "send_limited" : "send_failed";
    return set({ busy: null, message });
  }

  /** Emails a code; the caller has checked that it may. */
  async function send() {
    if (!isSamePerson()) return stop();
    const asked = run;
    set({ busy: "send", message: null });
    const answer = await orElse(() => deps.api.call(requestAccountDeletionCode, {}), noAnswer);
    await orElse(async () => deps.onAnswer?.("code", answer), undefined);
    if (asked !== run) return;
    if (isOver(answer)) return stop();
    if (!answer.ok) return sendRefused(answer);
    waitToResend(answer.value.resendAfterSeconds);
    set({ step: "code", busy: null, digits: "" });
  }

  /** Step 1 read again, then the caller's own check. True when the delete may be sent. */
  async function mayDelete(): Promise<boolean> {
    const answer = await orElse(() => deps.api.call(getAccountDeletion, {}), noAnswer);
    if (isOver(answer)) {
      stop();
      return false;
    }
    if (!answer.ok) {
      set({ busy: null, message: "check_failed" });
      return false;
    }
    if (!answer.value.canDelete || closesMore(state.deletion, answer.value)) {
      set({ ...start, step: "check", deletion: answer.value, message: "changed" });
      return false;
    }
    const go = await orElse(async () => (await deps.beforeDelete?.()) ?? "go", "failed");
    if (!isSamePerson()) {
      stop();
      return false;
    }
    if (go !== "go") set({ busy: null, message: go === "failed" ? "check_failed" : null });
    return go === "go";
  }

  async function deleteRefused(answer: Refusal) {
    const { code } = answer.error;
    if (mayHaveWorked(answer)) return set({ busy: null, unknown: true });
    if (code === "open_balance" || code === "started_job") return check({ message: "changed" });
    if (code === "code_invalid") {
      return set({ busy: null, unknown: false, digits: "", message: "code_wrong" });
    }
    if (code === "no_login_email") {
      return set({ busy: null, unknown: false, message: "no_login_email" });
    }
    // These come before the API looks at the account: what we don't know stays.
    set({ busy: null, message: code === "rate_limited" ? "delete_limited" : "delete_failed" });
  }

  async function endSession() {
    if (!isSamePerson()) return stop();
    set({ busy: "log_out", message: null });
    try {
      await deps.logOut();
      set({ busy: null });
    } catch {
      set({ busy: null, message: "log_out_failed" });
    }
  }

  return {
    state: (): DeleteAccountState => ({ ...state, email: deps.email(), resendIn: resendIn() }),
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Step 1, read fresh with empty fields. Also Try again when that read failed. */
    async open() {
      if (state.busy === null) await check();
    },
    /** False when it must stay open: the delete is on its way, or the account is gone. */
    close(): boolean {
      if (state.busy === "delete" || state.busy === "log_out" || state.step === "deleted") {
        return false;
      }
      run += 1;
      set({ ...start });
      return true;
    },
    typeWord(word: string) {
      if (state.step === "check" && state.busy === null) set({ word, message: null });
    },
    typeCode(typed: string) {
      if (state.step !== "code" || state.busy !== null) return;
      set({ digits: codeDigits(typed).digits, message: null });
    },
    async askCode() {
      const { step, busy, deletion, word } = state;
      if (step === "check" && busy === null && deletion?.canDelete && isDeleteWord(word)) {
        await send();
      }
    },
    /** Off while we don't know: a new code would replace the one Try again sends. */
    async resend() {
      const { step, busy, unknown } = state;
      if (step === "code" && busy === null && !unknown && resendIn() === 0) await send();
    },
    /** Also Try again: the same code is sent, and the API answers a delete that worked again. */
    async deleteAccount() {
      const { step, busy, digits } = state;
      if (step !== "code" || busy !== null || !codeDigits(digits).complete) return;
      if (!isSamePerson()) return stop();
      set({ busy: "delete", message: null });
      if (!(await mayDelete())) return;
      const answer = await orElse(
        () => deps.api.call(deleteMyAccount, { body: { code: digits } }),
        noAnswer,
      );
      await orElse(async () => deps.onAnswer?.("delete", answer), undefined);
      if (isOver(answer)) return stop();
      if (!answer.ok) return deleteRefused(answer);
      set({ ...start, step: "deleted" });
      await endSession();
    },
    /** Log out by the person: after `no_login_email`, or again when it failed after the delete. */
    async logOut() {
      const mayLogOut = state.step === "deleted" || state.message === "no_login_email";
      const isRetry = state.message === "log_out_failed";
      if (state.busy === null && (mayLogOut || isRetry)) await endSession();
    },
  };
}

export type DeleteAccountSteps = ReturnType<typeof createDeleteAccountSteps>;

// Send feedback (B328): the text, one key per message, and what happened to it. Both apps use these
// steps; the words are each app's own.
// Spec: agent-os/specs/2026-12-22-2308-help-screens
import type { ApiClient, ApiResult } from "./contract/client";
import { feedbackLimits, sendFeedback } from "./contract/support";
import { cleanDevice } from "./help";

export interface FeedbackState {
  text: string;
  /**
   * too_long: nothing was sent. limited: too much feedback lately. unknown: no answer came, so it
   * may have been sent. failed: the API refused it.
   */
  step: "idle" | "busy" | "sent" | "too_long" | "limited" | "unknown" | "failed";
  /** Characters over the limit. */
  over: number;
  canSend: boolean;
}

export interface FeedbackDeps {
  api: Pick<ApiClient, "call">;
  /** Where it was sent from, e.g. "me/help". */
  screen: string;
  appVersion: string;
  device: string;
  newKey: () => string;
  /** False once someone else, or no one, is signed in: then nothing of the answer shows. */
  isSamePerson?: () => boolean;
}

/** As the contract takes it: a paste may bring `\r\n` and control characters. */
const cleanText = (text: string): string =>
  text
    .replace(/\r\n?/g, "\n")
    // biome-ignore lint/suspicious/noControlCharactersInRegex: the contract refuses them
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/g, "")
    .trim();

function failureStep(answer: Extract<ApiResult<unknown>, { ok: false }>): FeedbackState["step"] {
  if (answer.error.code === "rate_limited") return "limited";
  // The client's own check stopped it.
  if (answer.error.code === "validation_failed") return "failed";
  // No status: no answer came. A 2xx we can't read was saved.
  return answer.status === undefined || answer.status < 300 ? "unknown" : "failed";
}

export function createFeedbackSteps(deps: FeedbackDeps) {
  const isSamePerson = deps.isSamePerson ?? (() => true);
  const listeners = new Set<() => void>();
  let text = "";
  let step: FeedbackState["step"] = "idle";
  /**
   * The last message without a yes. The same words keep its key, after a failure too: the API
   * stores no refusal under a key, and a 5xx may come after the message was saved.
   */
  let last: { text: string; businessId: string; key: string } | null = null;

  const set = (next: FeedbackState["step"], nextText = text) => {
    step = next;
    text = nextText;
    for (const listener of listeners) listener();
  };

  async function call(businessId: string, clean: string): Promise<FeedbackState["step"]> {
    if (last?.text !== clean || last.businessId !== businessId) {
      last = { text: clean, businessId, key: deps.newKey() };
    }
    try {
      const answer = await deps.api.call(sendFeedback, {
        params: { businessId },
        body: {
          text: clean,
          screen: deps.screen,
          appVersion: deps.appVersion,
          device: cleanDevice(deps.device),
        },
        idempotencyKey: last.key,
      });
      return answer.ok ? "sent" : failureStep(answer);
    } catch {
      return "unknown";
    }
  }

  return {
    state(): FeedbackState {
      const clean = cleanText(text);
      return {
        text,
        step,
        over: Math.max(0, clean.length - feedbackLimits.textMaxChars),
        canSend: step !== "busy" && clean !== "",
      };
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Ignored while a message is on its way: its answer would clear the new words. */
    setText(next: string) {
      if (step !== "busy") set("idle", next);
    },
    /** One at a time. Nothing waits to be sent later: the person presses Send again. */
    async send(businessId: string): Promise<void> {
      const clean = cleanText(text);
      if (step === "busy" || clean === "" || !isSamePerson()) return;
      if (clean.length > feedbackLimits.textMaxChars) return set("too_long");
      set("busy");
      const result = await call(businessId, clean);
      if (!isSamePerson()) return set("idle", "");
      if (result !== "sent") return set(result);
      last = null;
      set("sent", "");
    },
  };
}

export type FeedbackSteps = ReturnType<typeof createFeedbackSteps>;

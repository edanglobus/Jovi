// The split of a close not sent yet (B321): asked 300 ms after the last change, and only the newest
// answer counts. The rules are the phone's, in @jovi/shared `close-job`.
import {
  askPreview,
  CLOSE_PREVIEW_DEBOUNCE_MS,
  type ClosePlan,
  codeOf,
  donePreviewBody,
  type PreviewBody,
  type PreviewState,
  type PreviewView,
  previewAnswered,
  startPreview,
} from "@jovi/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { askClosePreview } from "../api";

/** `close` is null while the form is closed or not filled: nothing is asked. Of one not paid there is no split
 * yet (B933). */
export function useClosePreview(jobId: string | null, close: ClosePlan | null) {
  const [state, setState] = useState<PreviewState & { asked: string | null }>({
    ...startPreview(),
    asked: null,
  });
  // The ticket counter must survive renders between an ask and its answer.
  const latest = useRef<PreviewState>(state);
  const isPaid = close !== null && close.paymentMethod !== null;
  const body = jobId === null || !isPaid ? null : JSON.stringify(donePreviewBody(close));

  const ask = useCallback(
    (asking: string | null, delayMs: number) => {
      const update = (next: PreviewState) => {
        latest.current = next;
        setState({ ...next, asked: asking });
      };
      const { state: next, ticket } = askPreview(
        latest.current,
        asking === null ? null : (JSON.parse(asking) as PreviewBody),
      );
      update(next);
      if (ticket === null || asking === null || jobId === null) return undefined;
      const timer = setTimeout(async () => {
        const answer = await askClosePreview(jobId, JSON.parse(asking) as PreviewBody).catch(
          (error: unknown) => ({
            ok: false as const,
            error: { code: codeOf(error) ?? "internal_error", message: "" },
          }),
        );
        if (latest.current.current === ticket) {
          update(previewAnswered(latest.current, ticket, answer));
        }
      }, delayMs);
      return () => clearTimeout(timer);
    },
    [jobId],
  );
  useEffect(() => ask(body, CLOSE_PREVIEW_DEBOUNCE_MS), [ask, body]);

  // Numbers of other values never show, not even for the one draw before the effect runs.
  const view: PreviewView =
    state.asked === body ? state.view : { kind: body === null ? "waiting" : "loading" };
  return { view, onRetry: () => void ask(body, 0) };
}

// The split preview (B90): asks the API after the tech stops changing the close form, and keeps
// only the newest answer. Rules live in ../close-preview.ts.
// Spec: agent-os/specs/2026-12-14-2105-close-split-preview
import { previewJobClose } from "@jovi/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../auth";
import type { CloseForm } from "../close-form";
import {
  askPreview,
  CLOSE_PREVIEW_DEBOUNCE_MS,
  type PreviewBody,
  type PreviewState,
  previewAnswered,
  previewBody,
  startPreview,
} from "../close-preview";

export function useClosePreview(
  businessId: string,
  jobId: string,
  form: CloseForm,
  userId: string | null,
) {
  const [state, setState] = useState(startPreview);
  // The ticket counter must survive renders between an ask and its answer.
  const latest = useRef<PreviewState>(state);
  const update = useCallback((next: PreviewState) => {
    latest.current = next;
    setState(next);
  }, []);

  const body = previewBody(businessId, form, userId);
  const bodyText = body ? JSON.stringify(body) : null;

  const ask = useCallback(
    (asking: PreviewBody | null, delayMs: number) => {
      const asked = askPreview(latest.current, asking);
      update(asked.state);
      const { ticket } = asked;
      if (ticket === null || !asking) return undefined;
      const timer = setTimeout(async () => {
        try {
          const answer = await api.call(previewJobClose, { params: { jobId }, body: asking });
          update(previewAnswered(latest.current, ticket, answer));
        } catch (error) {
          // A throw outside the API call: the card offers Try again; close still works. Logged
          // with a constant text and the error's name only (no form data); Sentry waits on ADR 0005.
          console.error(
            "close split preview failed",
            error instanceof Error ? error.name : "unknown",
          );
          update(
            previewAnswered(latest.current, ticket, {
              ok: false,
              error: { code: "internal_error", message: "" },
            }),
          );
        }
      }, delayMs);
      return () => clearTimeout(timer);
    },
    [jobId, update],
  );

  useEffect(
    () => ask(bodyText ? (JSON.parse(bodyText) as PreviewBody) : null, CLOSE_PREVIEW_DEBOUNCE_MS),
    [ask, bodyText],
  );

  return { view: state.view, retry: () => ask(body, 0) };
}

// What a Storage PUT status means for the photo (B171). Spec: agent-os/specs/2026-12-15-1510-photo-shrink
import type { PutAnswer } from "./photo-device";

// Storage answers 400 or 403 to a signed link that ran out: the next round asks a fresh one.
const freshLinkHelps = new Set([400, 403]);

export function putAnswerFor(status: number): PutAnswer {
  if (status >= 200 && status < 300) return { kind: "ok" };
  if (status === 409) return { kind: "already_there" };
  if (status >= 500 || freshLinkHelps.has(status)) return { kind: "unreachable" };
  return { kind: "refused", status };
}

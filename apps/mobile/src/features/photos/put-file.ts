// The PUT of a photo to its signed link, with a time limit (B696), apart from the adapter so it is
// tested. Spec: agent-os/specs/2026-12-26-1140-upload-time-limits
import { stopAfter, uploadLimitMs } from "@jovi/shared";
import type { PutAnswer } from "./photo-device";
import { putAnswerFor } from "./put-answer";

interface PutInit {
  method: string;
  headers: Record<string, string>;
  body: Uint8Array<ArrayBuffer>;
  signal: AbortSignal;
}
type Fetch = (
  url: string,
  init: PutInit,
) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

/** Promise chains, not `async`: each async function costs the phone bundle some hundred bytes. */
export const putFile = (
  fetch: Fetch,
  url: string,
  body: Uint8Array<ArrayBuffer>,
  mimeType: string,
): Promise<PutAnswer> =>
  stopAfter(uploadLimitMs(body.length), (signal) =>
    fetch(url, { method: "PUT", headers: { "Content-Type": mimeType }, body, signal }).then(
      (answer) =>
        (answer.ok ? Promise.resolve("") : answer.text().catch(() => "")).then((said) =>
          putAnswerFor(answer.status, said),
        ),
    ),
  ).catch(() => ({ kind: "unreachable" }));

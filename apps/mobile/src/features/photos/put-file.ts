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

export async function putFile(
  fetch: Fetch,
  url: string,
  body: Uint8Array<ArrayBuffer>,
  mimeType: string,
): Promise<PutAnswer> {
  try {
    return await stopAfter(uploadLimitMs(body.length), async (signal) => {
      const headers = { "Content-Type": mimeType };
      const answer = await fetch(url, { method: "PUT", headers, body, signal });
      const said = answer.ok ? "" : await answer.text().catch(() => "");
      return putAnswerFor(answer.status, said);
    });
  } catch {
    return { kind: "unreachable" };
  }
}

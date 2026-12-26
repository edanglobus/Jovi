// Sending a business's logo (B148), moved down from Settings for setup (B322): the browser's checks,
// then start, PUT to the signed Storage link and finish. The API checks the file again.
// Spec: agent-os/specs/2026-12-21-0730-business-logo
import {
  type BusinessLogo,
  businessLogoFile,
  finishBusinessLogo,
  oneLine,
  startBusinessLogo,
  stopAfter,
  uploadLimitMs,
} from "@jovi/shared";
import { getApi } from "../../api";
import { t } from "../../i18n";
import { getWebAuth } from "../auth";

/** For a file whose name has nothing left once cleaned: a good picture is not refused for its name. */
const NO_FILE_NAME = "logo";

const KB = 1024;
const MB = 1024 * KB;

/** "84 KB" under 1 MB, else "6.4 MB". */
export const fileSize = (bytes: number) =>
  bytes < MB
    ? t("logo.kb", { amount: Math.max(1, Math.round(bytes / KB)).toLocaleString("en-US") })
    : t("logo.mb", { amount: (bytes / MB).toFixed(1) });

/** The red message for a file the browser refuses, or null when it may go. */
export function fileProblem(file: { name: string; type: string; size: number }): string | null {
  const types: readonly string[] = businessLogoFile.mimeTypes;
  if (!types.includes(file.type)) return t("logo.wrongType", { name: file.name });
  if (file.size > businessLogoFile.maxBytes) {
    return t("logo.tooBig", { name: file.name, size: fileSize(file.size) });
  }
  return null;
}

/** Aborted when one of them is. Not `AbortSignal.any`: Safari has it only since 17.4. */
function anyOf(...signals: (AbortSignal | undefined)[]): AbortSignal {
  const stop = new AbortController();
  for (const signal of signals) {
    if (signal?.aborted) stop.abort();
    signal?.addEventListener("abort", () => stop.abort());
  }
  return stop.signal;
}

/** PUTs the file to the signed link; true when Storage kept it. A caller with a `signal` stops it sooner. */
async function put(url: string, file: File, signal: AbortSignal | undefined): Promise<boolean> {
  try {
    return await stopAfter(uploadLimitMs(file.size), async (tooLate) => {
      const headers = { "Content-Type": file.type };
      const init = { method: "PUT", headers, body: file, signal: anyOf(tooLate, signal) };
      return (await fetch(url, init)).ok;
    });
  } catch {
    return false;
  }
}

export type LogoSent =
  | { kind: "saved"; logo: BusinessLogo }
  /** The API can't use this file. */
  | { kind: "refused" }
  /** `isUnsure`: the last call got no answer, so it may be saved. */
  | { kind: "failed"; isUnsure?: true }
  /** The person logged out while it was on its way. */
  | { kind: "ended" };

/**
 * Sends a checked file. Aborting `signal` before `onFinish` runs means it is never finished, so the old
 * logo stays.
 */
export async function sendBusinessLogo(
  businessId: string,
  file: File,
  { signal, onFinish }: { signal?: AbortSignal; onFinish?: () => void } = {},
): Promise<LogoSent> {
  const { sessionRun } = getWebAuth();
  const run = sessionRun.current();
  const id = crypto.randomUUID();
  const started = await getApi().call(startBusinessLogo, {
    params: { businessId },
    body: {
      id,
      fileName: oneLine(file.name) || NO_FILE_NAME,
      mimeType: file.type as "image/png",
      sizeBytes: file.size,
    },
  });
  if (!started.ok) return { kind: started.status === 400 ? "refused" : "failed" };
  if (!(await put(started.value.upload.url, file, signal))) return { kind: "failed" };
  // The PUT is outside getApi(): never finish it in the next person's name (B390).
  if (sessionRun.current() !== run) return { kind: "ended" };
  if (signal?.aborted) return { kind: "failed" };
  onFinish?.();
  const finished = await getApi().call(finishBusinessLogo, {
    params: { businessId, logoId: id },
  });
  if (finished.ok) return { kind: "saved", logo: finished.value.logo };
  // No status: no answer came.
  return finished.status === undefined ? { kind: "failed", isUnsure: true } : { kind: "failed" };
}

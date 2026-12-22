// The Logo card's state (B148, design 269:13036): load the logo, upload (check in the browser,
// start, PUT the file to the signed Storage link, finish) and remove. Applied at once, never on
// Save. The API checks the file again; Storage refuses the rest.
// Spec: agent-os/specs/2026-12-21-0730-business-logo
import {
  type BusinessLogo,
  businessLogoFile,
  finishBusinessLogo,
  getBusinessLogo,
  removeBusinessLogo,
  startBusinessLogo,
} from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { getApi } from "../../../api";
import { t } from "../../../i18n";
import { getWebAuth } from "../../auth";

const KB = 1024;
const MB = 1024 * KB;

/** "84 KB" under 1 MB, else "6.4 MB". */
export const fileSize = (bytes: number) =>
  bytes < MB
    ? t("settings.logo.kb", { amount: Math.max(1, Math.round(bytes / KB)).toLocaleString("en-US") })
    : t("settings.logo.mb", { amount: (bytes / MB).toFixed(1) });

/** The red message for a file the browser refuses, or null when it may go. */
export function fileProblem(file: { name: string; type: string; size: number }): string | null {
  const types: readonly string[] = businessLogoFile.mimeTypes;
  if (!types.includes(file.type)) return t("settings.logo.wrongType", { name: file.name });
  if (file.size > businessLogoFile.maxBytes) {
    return t("settings.logo.tooBig", { name: file.name, size: fileSize(file.size) });
  }
  return null;
}

/** bad_file: red, the drop zone shows the rule. failed: try again. */
export type LogoProblem = { kind: "bad_file" | "failed"; message: string };

const logoKey = (businessId: string) => ["settings", businessId, "logo"] as const;

/** PUTs the file to the signed link; true when Storage kept it. */
async function put(url: string, file: File): Promise<boolean> {
  try {
    const answer = await fetch(url, {
      method: "PUT",
      headers: { "Content-Type": file.type },
      body: file,
    });
    return answer.ok;
  } catch {
    return false;
  }
}

export function useBusinessLogo(businessId: string) {
  const client = useQueryClient();
  const logo = useQuery({
    queryKey: logoKey(businessId),
    queryFn: async () => {
      const result = await getApi().call(getBusinessLogo, { params: { businessId } });
      if (!result.ok) throw new Error(result.error.code);
      return result.value.logo;
    },
    staleTime: 0,
    // The read link is short-lived: read again on each opening.
    gcTime: 0,
  });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<LogoProblem | null>(null);

  const saved = (next: BusinessLogo | null) => client.setQueryData(logoKey(businessId), next);
  const failed = () => setProblem({ kind: "failed", message: t("settings.logo.failed") });

  const upload = async (file: File) => {
    const refused = fileProblem(file);
    if (refused) return setProblem({ kind: "bad_file", message: refused });
    setProblem(null);
    setBusy(true);
    try {
      const { sessionRun } = getWebAuth();
      const run = sessionRun.current();
      const id = crypto.randomUUID();
      const started = await getApi().call(startBusinessLogo, {
        params: { businessId },
        body: { id, fileName: file.name, mimeType: file.type as "image/png", sizeBytes: file.size },
      });
      if (!started.ok) {
        if (started.status === 400) {
          return setProblem({
            kind: "bad_file",
            message: t("settings.logo.refused", { name: file.name }),
          });
        }
        return failed();
      }
      if (!(await put(started.value.upload.url, file))) return failed();
      // The PUT is outside getApi(): never finish it in the next person's name (B390).
      if (sessionRun.current() !== run) return;
      const finished = await getApi().call(finishBusinessLogo, {
        params: { businessId, logoId: id },
      });
      if (!finished.ok) return failed();
      saved(finished.value.logo);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setProblem(null);
    setBusy(true);
    const result = await getApi().call(removeBusinessLogo, { params: { businessId } });
    setBusy(false);
    if (result.ok) return saved(null);
    setProblem({ kind: "failed", message: t("settings.logo.removeFailed") });
  };

  return {
    state: logo.isError ? "failed" : logo.data === undefined ? "loading" : "ready",
    logo: logo.data ?? null,
    busy,
    problem,
    upload: (file: File) => void upload(file),
    remove: () => void remove(),
  } as const;
}

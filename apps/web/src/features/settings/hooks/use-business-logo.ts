// The Logo row's state (B148, design 269:13036): load the logo, upload (`features/ui`'s
// business-logo.ts) and remove. Applied at once, never on Save.
// Spec: agent-os/specs/2026-12-21-0730-business-logo
import { type BusinessLogo, getBusinessLogo, removeBusinessLogo } from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { getApi } from "../../../api";
import { t } from "../../../i18n";
import { fileProblem, sendBusinessLogo } from "../../ui";

const logoKey = (businessId: string) => ["settings", businessId, "logo"] as const;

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
  const [problem, setProblem] = useState<string | null>(null);

  const saved = (next: BusinessLogo | null) => client.setQueryData(logoKey(businessId), next);

  const upload = async (file: File) => {
    const refused = fileProblem(file);
    if (refused) return setProblem(refused);
    setProblem(null);
    setBusy(true);
    try {
      const sent = await sendBusinessLogo(businessId, file);
      if (sent.kind === "saved") saved(sent.logo);
      if (sent.kind === "failed") setProblem(t("logo.failed"));
      if (sent.kind === "refused") setProblem(t("logo.refused", { name: file.name }));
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
    setProblem(t("logo.removeFailed"));
  };

  return {
    state:
      logo.data !== undefined ? "ready" : logo.isError && !logo.isFetching ? "failed" : "loading",
    retry: () => void logo.refetch(),
    logo: logo.data ?? null,
    busy,
    problem,
    upload: (file: File) => void upload(file),
    remove: () => void remove(),
  } as const;
}

export type BusinessLogoState = ReturnType<typeof useBusinessLogo>;

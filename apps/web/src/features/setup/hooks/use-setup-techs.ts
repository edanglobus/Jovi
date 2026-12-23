// Setup step 4's state (B472): techs or alone, the typed share, and Continue (one at a time). The answers
// wait in the page's QueryClient (kept.ts), so Back keeps them.
import { confirmGetStartedSetup, setBusinessSplit } from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { getApi } from "../../../api";
import type { TextKey } from "../../../i18n";
import { useOnce, withinLimit } from "../../auth";
import { shareOf, splitQuery } from "../../ui";
import { dropKept, keep, keptOf, type TechsAnswer } from "../kept";
import { SETUP_INVITE_PATH, SETUP_JOB_TYPES_PATH, SETUP_READY_PATH } from "../setup-steps";
import { watchSession } from "../watch-session";

/** How long Continue waits for the confirm, so that a hung call holds no page. */
const CONFIRM_LIMIT_MS = 5 * 1000;

export function useSetupTechs(businessId: string) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [answer, setAnswer] = useState<TechsAnswer>(
    () => keptOf(client, businessId).techs ?? { isAlone: false, typed: null },
  );
  const [saved, setSaved] = useState<number | null>(null);
  const split = splitQuery(businessId);
  const read = useQuery({
    ...split,
    // Read on each opening; never again under what is typed.
    enabled: saved === null,
    staleTime: 0,
  });
  if (saved === null && read.isSuccess && read.isFetchedAfterMount) {
    setSaved(read.data.split.defaultTechPercent);
  }
  const [isWrong, setWrong] = useState(false);
  const [error, setError] = useState<TextKey | null>(null);
  const { busy, once } = useOnce();
  const { isAlone } = answer;
  const typed = answer.typed ?? String(saved ?? "");

  const change = (next: TechsAnswer) => {
    // What is on its way is what the step ends with.
    if (busy) return;
    setAnswer(next);
    keep(client, businessId, { techs: next });
    setWrong(false);
    setError(null);
  };

  /** Sent also when it did not change: the owner has now said it. True when saved. */
  const saveShare = async (isOver: () => boolean) => {
    const defaultTechPercent = shareOf(typed);
    setWrong(defaultTechPercent === null);
    if (defaultTechPercent === null) return false;
    const result = await getApi().call(setBusinessSplit, {
      params: { businessId },
      body: { defaultTechPercent },
    });
    if (isOver()) return false;
    if (!result.ok) {
      setError("settings.saveFailed");
      return false;
    }
    // Step 5 shows it. The API's from here on, not what was typed.
    client.setQueryData(split.queryKey, result.value);
    keep(client, businessId, { techs: undefined });
    return true;
  };

  const save = () =>
    once(async () => {
      if (saved === null) return;
      const isOver = watchSession();
      setError(null);
      if (!isAlone && !(await saveShare(isOver))) return;
      // B488: Continue counts as checked. A failure or no answer is ignored on purpose: it only
      // leaves the step open in Get started.
      const confirm = getApi().call(confirmGetStartedSetup, { body: { businessId } });
      await withinLimit(confirm, CONFIRM_LIMIT_MS).catch(() => null);
      if (isOver()) return;
      await (isAlone
        ? navigate({ to: SETUP_READY_PATH, search: { businessId, alone: true } })
        : navigate({ to: SETUP_INVITE_PATH, search: { businessId } }));
    });

  return {
    state: saved !== null ? "ready" : read.isError && !read.isFetching ? "failed" : "loading",
    retry: () => void read.refetch(),
    /** What the API holds; the example shows it while what is typed is no share. */
    saved: saved ?? 0,
    isAlone,
    typed,
    isWrong,
    error,
    busy,
    pickAlone: (next: boolean) => change({ ...answer, isAlone: next }),
    type: (next: string) => change({ ...answer, typed: next }),
    save: () => void save(),
    back: () => void navigate({ to: SETUP_JOB_TYPES_PATH, search: { businessId } }),
    finishLater: () => {
      dropKept(client, businessId);
      void navigate({ to: "/" });
    },
  } as const;
}

export type SetupTechsState = ReturnType<typeof useSetupTechs>;

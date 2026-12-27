// Setup step 4's state (B472): techs or alone (saved since B537), the typed share, and Continue (one at a
// time). The answers wait in the page's QueryClient (kept.ts), so Back keeps them.
import {
  confirmGetStartedSetup,
  getBusinessDetails,
  setBusinessSplit,
  shareOf,
  updateBusinessDetails,
  valueOrThrow,
} from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { getApi } from "../../../api";
import type { TextKey } from "../../../i18n";
import { useOnce, withinLimit } from "../../auth";
import { isNetworkFailure, splitQuery } from "../../ui";
import { dropKept, keep, keptOf, type TechsAnswer } from "../kept";
import { SETUP_IMPORT_PATH, SETUP_INVITE_PATH, SETUP_JOB_TYPES_PATH } from "../setup-steps";
import { watchSession } from "../watch-session";

/** How long Continue waits for the confirm, so that a hung call holds no page. */
const CONFIRM_LIMIT_MS = 5 * 1000;

/** What the API holds when the step opens. */
interface Saved {
  percent: number;
  /** null: not answered yet. */
  worksAlone: boolean | null;
}

const saveFailedLine = (code: string): TextKey =>
  isNetworkFailure(code) ? "ui.noAnswer" : "settings.saveFailed";

export function useSetupTechs(businessId: string) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [answer, setAnswer] = useState<TechsAnswer>(
    () => keptOf(client, businessId).techs ?? { isAlone: null, typed: null },
  );
  const [saved, setSaved] = useState<Saved | null>(null);
  const split = splitQuery(businessId);
  const read = useQuery({
    ...split,
    // Read on each opening; never again under what is typed.
    enabled: saved === null,
    staleTime: 0,
  });
  const business = useQuery({
    queryKey: ["setup", "works-alone", businessId],
    queryFn: async () =>
      valueOrThrow(await getApi().call(getBusinessDetails, { params: { businessId } })).business,
    enabled: saved === null,
    staleTime: 0,
    gcTime: 0,
  });
  const reads = [read, business];
  if (
    saved === null &&
    read.data &&
    business.data &&
    reads.every((one) => one.isFetchedAfterMount)
  ) {
    setSaved({
      percent: read.data.split.defaultTechPercent,
      worksAlone: business.data.worksAlone ?? null,
    });
  }
  /** `worksAlone` was sent and failed: the API may hold it, so the next try always sends. */
  const [isUnsure, setUnsure] = useState(false);
  const [isWrong, setWrong] = useState(false);
  const [error, setError] = useState<TextKey | null>(null);
  const { busy, once } = useOnce();
  const isAlone = answer.isAlone ?? saved?.worksAlone ?? false;
  const typed = answer.typed ?? String(saved?.percent ?? "");

  const change = (next: TechsAnswer) => {
    // What is on its way is what the step ends with.
    if (busy) return;
    setAnswer(next);
    keep(client, businessId, { techs: next });
    setWrong(false);
    setError(null);
  };

  /** Sent also when it did not change: the owner has now said it. True when saved, or not asked. */
  const saveShare = async (isOver: () => boolean) => {
    if (isAlone) return true;
    const defaultTechPercent = shareOf(typed);
    setWrong(defaultTechPercent === null);
    if (defaultTechPercent === null) return false;
    const result = await getApi().call(setBusinessSplit, {
      params: { businessId },
      body: { defaultTechPercent },
    });
    if (isOver()) return false;
    if (!result.ok) {
      setError(saveFailedLine(result.error.code));
      return false;
    }
    // Step 5 shows it. The API's from here on, not what was typed.
    client.setQueryData(split.queryKey, result.value);
    keep(client, businessId, { techs: { ...answer, typed: null } });
    return true;
  };

  /** Unlike the confirm it must be saved: Ready and Get started follow it. True when it is. */
  const saveAlone = async (isOver: () => boolean) => {
    if (saved?.worksAlone !== isAlone || isUnsure) {
      const result = await getApi().call(updateBusinessDetails, {
        params: { businessId },
        body: { worksAlone: isAlone },
      });
      if (isOver()) return false;
      if (!result.ok) {
        setUnsure(true);
        setError(saveFailedLine(result.error.code));
        return false;
      }
    }
    const { techs } = keptOf(client, businessId);
    keep(client, businessId, {
      techs: techs && { ...techs, isAlone: null },
      skippedInvite: isAlone,
    });
    return true;
  };

  const save = () =>
    once(async () => {
      if (saved === null) return;
      const isOver = watchSession();
      setError(null);
      if (!(await saveShare(isOver)) || !(await saveAlone(isOver))) return;
      // B488: Continue counts as checked. A failure or no answer is ignored on purpose: it only
      // leaves the step open in Get started.
      const confirm = getApi().call(confirmGetStartedSetup, { body: { businessId } });
      await withinLimit(confirm, CONFIRM_LIMIT_MS).catch(() => null);
      if (isOver()) return;
      await navigate({
        to: isAlone ? SETUP_IMPORT_PATH : SETUP_INVITE_PATH,
        search: { businessId },
      });
    });

  return {
    state:
      saved !== null
        ? "ready"
        : reads.some((one) => one.isError && !one.isFetching)
          ? "failed"
          : "loading",
    retry: () => {
      for (const one of reads) if (one.isError) void one.refetch();
    },
    /** What the API holds; the example shows it while what is typed is no share. */
    saved: saved?.percent ?? 0,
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

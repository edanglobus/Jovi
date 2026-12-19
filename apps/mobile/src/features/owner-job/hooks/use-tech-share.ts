// Tech share sheet (B187): the pick, the API's preview of it, and Save share. Rules in
// ../tech-share.ts. The pick lives only while the sheet is open: the screen keys the sheet.
import { type JobPercentPreview, previewJobPercent } from "@jovi/shared";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { api, valueOrThrow } from "../../auth";
import { askedPercent, type SaveOutcome, saveShare, startPick, stepPick } from "../tech-share";
import { ownerJobKey } from "./use-owner-job";

export function useTechShare(businessId: string, jobId: string, saved: JobPercentPreview) {
  const queryClient = useQueryClient();
  const [pick, setPick] = useState(() => startPick(saved));
  const [outcome, setOutcome] = useState<SaveOutcome | null>(null);
  const [saving, setSaving] = useState(false);
  // Stops a second tap before React shows `saving`.
  const savingRef = useRef(false);
  const percent = askedPercent(pick, saved.followPercent);

  const preview = useQuery({
    queryKey: [...ownerJobKey(businessId, jobId), "share", percent],
    queryFn: async () =>
      valueOrThrow(
        await api.call(previewJobPercent, {
          params: { jobId },
          query: { businessId, jobPercent: percent },
        }),
      ).preview,
    // The card keeps the last split while the next one loads, so it never blinks.
    placeholderData: keepPreviousData,
  });

  // Owner job and the Jobs list (features/search reads under "jobsSearch"): a save or a close
  // changes what both show.
  const reload = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ownerJobKey(businessId, jobId) }),
      queryClient.invalidateQueries({ queryKey: ["jobsSearch"] }),
    ]);
  };

  const save = async (): Promise<SaveOutcome | null> => {
    if (savingRef.current) return null;
    savingRef.current = true;
    setSaving(true);
    try {
      const done = await saveShare({
        call: (route, input) => api.call(route, input),
        businessId,
        jobId,
        pick,
        followPercent: saved.followPercent,
        reload,
      });
      setOutcome(done);
      return done;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return {
    pick,
    choose: (next: typeof pick) => {
      setPick(next);
      setOutcome(null);
    },
    step: (by: 1 | -1) => setPick((now) => stepPick(now, by)),
    preview: preview.data ?? saved,
    outcome,
    saving,
    save,
  };
}

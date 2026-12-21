// Job types (B299): the two list reads, the sheet's two reads, the pick and Save share. Rules in
// ../job-types.ts. The pick lives only while the sheet is open: the screen keys the sheet.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { api } from "../../auth";
import {
  type JobTypePick,
  type JobTypeSaveOutcome,
  jobTypesView,
  readJobTypes,
  readShareSheet,
  saveJobTypeShare,
  startPick,
  stepPick,
} from "../job-types";

export const jobTypesKey = (businessId: string) => ["jobTypePercents", businessId] as const;

const call: typeof api.call = (route, input) => api.call(route, input);

export function useJobTypes(businessId: string) {
  const query = useQuery({
    queryKey: jobTypesKey(businessId),
    queryFn: () => readJobTypes({ call, businessId }),
  });
  return {
    view: jobTypesView(
      query.isFetching && query.data?.status !== "loaded"
        ? { status: "loading" }
        : (query.data ?? { status: "loading" }),
    ),
    retry: () => void query.refetch(),
  };
}

export function useJobTypeShare(businessId: string, jobTypeId: string, techPercent: number | null) {
  const queryClient = useQueryClient();
  const [pick, setPick] = useState<JobTypePick>(() => startPick(techPercent));
  const [outcome, setOutcome] = useState<JobTypeSaveOutcome | null>(null);
  const [saving, setSaving] = useState(false);
  // Stops a second tap before React shows `saving`.
  const savingRef = useRef(false);

  const reads = useQuery({
    queryKey: [...jobTypesKey(businessId), "sheet"],
    queryFn: () => readShareSheet({ call, businessId }),
  });

  const save = async (): Promise<JobTypeSaveOutcome | null> => {
    if (savingRef.current) return null;
    savingRef.current = true;
    setSaving(true);
    try {
      const done = await saveJobTypeShare({
        call,
        businessId,
        jobTypeId,
        pick,
        reload: () =>
          queryClient.invalidateQueries({ queryKey: jobTypesKey(businessId), exact: true }),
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
    choose: (next: JobTypePick) => {
      setPick(next);
      setOutcome(null);
    },
    step: (by: 1 | -1) => setPick((now) => stepPick(now, by)),
    read: reads.data ?? { members: null, businessDefault: null },
    outcome,
    saving,
    save,
  };
}

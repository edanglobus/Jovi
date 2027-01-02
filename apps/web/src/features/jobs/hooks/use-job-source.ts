// A job's source, saved by itself the moment it is picked (B1050): a close never waits for it, and it can be set after.
// Spec: agent-os/specs/2027-01-02-1030-source-after-close
import type { JobDetail, LeadSource } from "@jovi/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { saveSource } from "../api";
import { jobDetailKey } from "./use-job-detail";

/** The job as last read. */
export type SourceJob = Pick<JobDetail, "businessId" | "id" | "leadSource">;

export function useJobSource({ businessId, id: jobId, leadSource }: SourceJob) {
  const client = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const key = jobDetailKey(businessId, jobId);
  const save = useMutation({
    // One after the other: the last pick is the one that stays.
    scope: { id: `jobSource ${jobId}` },
    mutationFn: (picked: LeadSource | null) => saveSource(businessId, jobId, picked),
    onSuccess: async (_, picked) => {
      // A read on its way still has the old one.
      await client.cancelQueries({ queryKey: key });
      client.setQueryData<JobDetail>(key, (now) => now && { ...now, leadSource: picked });
      void client.invalidateQueries({ queryKey: key });
    },
  });
  return {
    value: save.isPending ? save.variables : leadSource,
    isOpen,
    hasFailed: save.isError,
    onToggle: () => setIsOpen(!isOpen),
    onPick: (picked: LeadSource | null) => save.mutate(picked),
  };
}

export type JobSource = ReturnType<typeof useJobSource>;

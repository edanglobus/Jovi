// A job's source, saved by itself the moment it is picked (B1050): a close never waits for it, and it can be set after.
// Spec: agent-os/specs/2027-01-02-1030-source-after-close
import { type LeadSource, setJobSource } from "@jovi/shared";
import type { FactRow } from "@jovi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { t } from "../../../i18n";
import { api, valueOrThrow } from "../../auth";

/** For a closed job's page; the API decides. A tech has no such page, and is asked at the close. */
export const canSetSource = (actions: readonly string[]) =>
  actions.includes("job.close") && actions.includes("job.view_all");

/** `read`: as the page last read it. */
export function useJobSource(businessId: string, jobId: string, read: LeadSource | null) {
  const client = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  /** What was saved here, until the page reads the job again. */
  const [saved, setSaved] = useState<{ over: LeadSource | null; now: LeadSource | null } | null>(
    null,
  );
  if (saved && saved.over !== read) setSaved(null);
  const save = useMutation({
    // One after the other: the last pick is the one that stays.
    scope: { id: `jobSource ${jobId}` },
    mutationFn: async (leadSource: LeadSource | null) => {
      valueOrThrow(
        await api.call(setJobSource, { params: { jobId }, body: { businessId, leadSource } }),
      );
    },
    onSuccess: (_, now) => {
      setSaved({ over: read, now });
      for (const page of ["pastJob", "ownerJob", "jobWork"]) {
        void client.invalidateQueries({ queryKey: [page, businessId, jobId] });
      }
    },
  });
  const held = saved && saved.over === read ? saved.now : read;
  return {
    value: save.isPending ? save.variables : held,
    isOpen,
    hasFailed: save.isError,
    onToggle: () => setIsOpen(!isOpen),
    onPick: (picked: LeadSource | null) => {
      setIsOpen(false);
      save.mutate(picked);
    },
  };
}

export type JobSource = ReturnType<typeof useJobSource>;

/** What the row's button does, and what it is read out as. */
export function sourceButton({ isOpen, value }: JobSource) {
  const word = isOpen ? "done" : value === null ? "add" : "edit";
  const label = t(`jobPage.source.${word}`);
  return {
    label,
    spoken: `${label}: ${t("newJob.source")}`,
    icon: ({ done: "check", add: "plus", edit: "pencil" } as const)[word],
  };
}

export const sourceText = (value: JobSource["value"], empty: string) =>
  value === null ? empty : t(`newJob.source.${value}`);

/** The source as a row of a closed job's page; its choices open under the rows. */
export const sourceFact = (source: JobSource): FactRow => ({
  key: "source",
  label: t("jobPage.foundUs"),
  value: sourceText(source.value, t("jobPage.source.none")),
  action: { ...sourceButton(source), onPress: source.onToggle },
});

// Edit job's state (B273): the job and zone from Owner job's reads, the flow from ../edit-job.ts,
// the save, the overlap dialog and the job type sheet (B311). Saved: Owner job and the calendar
// read again.
// Spec: agent-os/specs/2026-12-20-2250-owner-job-edit
import { businessClock, type Calendar, getCalendar, type JobEditExtras } from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useReducer, useState } from "react";
import { api } from "../../auth";
import { calendarKey } from "../../calendar";
import { useJobTypes } from "../../new-job";
import {
  createEditJobFlow,
  type EditJobFlow,
  type EditOutcome,
  type PickedType,
} from "../edit-job";
import { ownerJobKey, useOwnerJob } from "./use-owner-job";

export interface EditBusy {
  busyJobIds: string[];
  calendar: Calendar | undefined;
}

export function useEditJob(businessId: string, jobId: string, onDone: () => void) {
  const owner = useOwnerJob(businessId, jobId);
  const client = useQueryClient();
  const { job, timeZone } = owner;
  const jobTypes = useJobTypes(businessId);
  // One flow from the first loaded job: the owner's picks live in it (a read again keeps them),
  // a bump shows them.
  const [flow, setFlow] = useState<EditJobFlow>();
  useEffect(() => {
    if (!flow && job && timeZone) setFlow(createEditJobFlow({ call: api.call, job, timeZone }));
  }, [flow, job, timeZone]);
  const [, shown] = useReducer((n: number) => n + 1, 0);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<EditBusy | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  /** The day's calendar, for the busy job's words; none: the short form. */
  const busyCalendar = useCallback(
    async (at: string): Promise<Calendar | undefined> => {
      if (!timeZone) return undefined;
      const from = businessClock(new Date(at), timeZone).day;
      const result = await api.call(getCalendar, { query: { businessId, from, days: 1 } });
      return result.ok ? result.value : undefined;
    },
    [businessId, timeZone],
  );

  const land = useCallback(
    async (outcome: EditOutcome) => {
      setBusy(null);
      setMessage(null);
      switch (outcome.kind) {
        case "edited":
          await Promise.all([
            client.invalidateQueries({ queryKey: ownerJobKey(businessId, jobId) }),
            client.invalidateQueries({ queryKey: calendarKey(businessId) }),
          ]);
          onDone();
          return;
        case "unchanged":
        case "closed":
          onDone();
          return;
        case "tech_busy": {
          // The sent time's day: a move to another day finds the busy job there.
          const calendar = await busyCalendar(outcome.at).catch(() => undefined);
          setBusy({ busyJobIds: outcome.busyJobIds, calendar });
          return;
        }
        case "gone":
          setMessage(outcome.message);
          owner.refetch();
          return;
        case "failed":
          setMessage(outcome.message);
          return;
        case "invalid":
          return;
      }
    },
    [busyCalendar, client, businessId, jobId, onDone, owner],
  );

  const run = useCallback(
    async (step: () => Promise<EditOutcome>) => {
      setSaving(true);
      try {
        await land(await step());
      } finally {
        setSaving(false);
        shown();
      }
    },
    [land],
  );

  const change =
    <A extends unknown[]>(act: (...args: A) => void) =>
    (...args: A) => {
      act(...args);
      shown();
    };

  const typeId = flow?.view(new Date()).jobTypeId;
  const fields = jobTypes.data?.find((type) => type.id === typeId)?.fields ?? [];

  return {
    /** The shown job type's own fields (B622). */
    fields,
    typeField: change((key: string, value: string | boolean) => flow?.typeField(key, value)),
    editExtras: change((next: Partial<JobEditExtras>) => flow?.editExtras(next)),
    state: owner.state,
    refetch: owner.refetch,
    job,
    timeZone,
    flow,
    saving,
    busy,
    message,
    pickTime: change((picked: Date) => flow?.pickTime(picked)),
    pickLength: change((minutes: number | null) => flow?.pickLength(minutes)),
    openJobTypes: change(() => flow?.openJobTypes()),
    closeJobTypes: change(() => flow?.closeJobTypes()),
    pickJobType: change((type: PickedType) => flow?.pickJobType(type)),
    save: () => (flow ? run(() => flow.save(fields)) : undefined),
    saveAnyway: () => (flow ? run(flow.saveAnyway) : undefined),
    changeTime: change(() => {
      flow?.changeTime();
      setBusy(null);
    }),
    cancel: () => {
      flow?.cancel();
      onDone();
    },
  };
}

export type EditJobForm = ReturnType<typeof useEditJob>;

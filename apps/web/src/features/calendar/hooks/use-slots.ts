import { useBusinesses } from "../../auth";
import { useOpenNewJob } from "../../ui";
import type { SlotActions } from "../slot";

/** What a press on an empty slot does; null for a person who can't start a job in this business.
 * Display only: the API checks both again. */
export function useSlots(businessId: string | null): SlotActions {
  const businesses = useBusinesses();
  const openNewJob = useOpenNewJob();
  const held = businessId === null ? [] : (businesses[businessId] ?? []);
  if (businessId === null || !held.includes("job.create") || !openNewJob) return null;
  return {
    businessId,
    canAssign: held.includes("job.assign"),
    onPick: (slot) => openNewJob(undefined, slot),
  };
}

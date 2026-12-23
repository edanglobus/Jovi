import { useBusinesses } from "../../auth";
import { useOpenNewJob } from "../../ui";
import type { SlotActions } from "../slot";

/** Who may start a job in this business, and what a press on an empty slot does. Display only: the
 * API checks both again. */
export function useSlots(businessId: string | null): { canCreate: boolean; slots: SlotActions } {
  const businesses = useBusinesses();
  const openNewJob = useOpenNewJob();
  const held = businessId === null ? [] : (businesses[businessId] ?? []);
  const canCreate = held.includes("job.create");
  if (businessId === null || !canCreate || !openNewJob) return { canCreate, slots: null };
  return {
    canCreate,
    slots: {
      businessId,
      canAssign: held.includes("job.assign"),
      onPick: (slot) => openNewJob(undefined, slot),
    },
  };
}

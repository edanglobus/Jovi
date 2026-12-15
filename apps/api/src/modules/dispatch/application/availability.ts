// A tech turns new offers on or off in one business (F17, B75). Open offers stay.
// Spec: agent-os/specs/2026-12-14-2350-quiet-hours
import type { AvailabilityRepo } from "./ports";

/** No saved switch = available. null when the caller is not in the business. */
export const getAvailability =
  ({ availability }: { availability: AvailabilityRepo }) =>
  (userId: string, businessId: string) =>
    availability.get(userId, businessId);

export const setAvailability =
  ({ availability }: { availability: AvailabilityRepo }) =>
  (userId: string, input: { businessId: string; available: boolean }) =>
    availability.set(userId, input.businessId, input.available);

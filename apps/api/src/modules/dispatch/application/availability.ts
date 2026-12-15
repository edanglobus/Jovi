// A tech turns new offers on or off in one business (F17, B75). Open offers stay.
// Spec: agent-os/specs/2026-12-14-2350-quiet-hours
import { err, ok, type Result } from "@jovi/shared";
import type { AvailabilityRepo } from "./ports";

const outcomeOf = (available: boolean | null): Result<boolean, "not_found"> =>
  available === null ? err("not_found") : ok(available);

/** No saved switch = available. */
export const getAvailability =
  ({ availability }: { availability: AvailabilityRepo }) =>
  async (userId: string, businessId: string) =>
    outcomeOf(await availability.get(userId, businessId));

export const setAvailability =
  ({ availability }: { availability: AvailabilityRepo }) =>
  async (userId: string, input: { businessId: string; available: boolean }) =>
    outcomeOf(await availability.set(userId, input.businessId, input.available));

// Rules for reading the business time zone (B222): never held as fresh, read again when the app
// comes to the front, last zone kept on a failed read, dropped on 404. Pure, so vitest tests it.
// Spec: agent-os/specs/2026-12-15-2015-time-zone-refresh
import { getBusinessTimeZone } from "@jovi/shared";

/** The member route: every member (tech too) may read it, never an owner-only route (B164). */
export const ZONE_ROUTE = getBusinessTimeZone;

/** One key per business id (ADR 0010), and always asked again when a screen opens. */
export const businessTimeZoneOptions = (businessId: string) => ({
  queryKey: ["businessTimeZone", businessId] as const,
  staleTime: 0,
});

/** True only when the app moves from the back to the front. */
export const rereadOnFront = (app: { wasActive: boolean; active: boolean }): boolean =>
  !app.wasActive && app.active;

/**
 * The zone dates use. A failed or offline read keeps the last zone (TanStack keeps `data` on
 * error); 404 means the person may no longer see the business, so its zone is dropped.
 */
export const zoneToShow = (read: {
  data: string | undefined;
  errorCode: string | null;
}): string | undefined => (read.errorCode === "not_found" ? undefined : read.data);

// Freshness of New job's zone read (B222): asked again each time New job opens and when the app
// comes to the front, so an owner who just changed the zone books in the new one. Its source
// stays getBoard (issue #168). Self-contained: the shell door pulls in expo, which vitest can't
// load. Spec: agent-os/specs/2026-12-15-2015-time-zone-refresh

export const newJobZoneOptions = (businessId: string) => ({
  queryKey: ["newJob", "timeZone", businessId] as const,
  staleTime: 0,
});

/** True only when the app moves from the back to the front. */
export const newJobZoneRereads = (app: { wasActive: boolean; active: boolean }): boolean =>
  !app.wasActive && app.active;

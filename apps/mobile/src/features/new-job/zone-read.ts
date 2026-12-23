// New job's one board read (B222, B379): the business time zone and the techs. Asked again each time New
// job opens, when the app comes to the front, so an owner who just changed the zone books in the new
// one, and every minute while New job is open, so the button counts who is free now. Its source
// stays getBoard (issue #168). Self-contained: the shell door pulls in expo, which vitest can't
// load. Spec: agent-os/specs/2026-12-15-2015-time-zone-refresh
import type { Board } from "@jovi/shared";

const REREAD_MS = 60_000;

export const newJobZoneOptions = (businessId: string) => ({
  queryKey: ["newJob", "timeZone", businessId] as const,
  staleTime: 0,
  refetchInterval: REREAD_MS,
});

/** True only when the app moves from the back to the front. */
export const newJobZoneRereads = (app: { wasActive: boolean; active: boolean }): boolean =>
  !app.wasActive && app.active;

/** All New job needs of the board; the rest is not held. */
export const zoneAndTechs = ({
  timeZone,
  techs,
}: Partial<Board> & Pick<Board, "timeZone" | "techs">) => ({
  timeZone,
  techs,
});

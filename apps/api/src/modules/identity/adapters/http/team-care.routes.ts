// HTTP side of notes and days off (spec 2026-12-26-0100-team-notes-days-off) and the location switch
// (spec 2026-12-26-2300-location-per-tech). The definers check the
// action again, live.
import {
  addTimeOff as addTimeOffRoute,
  listTimeOff as listTimeOffRoute,
  removeTimeOff as removeTimeOffRoute,
  setMemberLocation as setMemberLocationRoute,
  setMemberNotes as setMemberNotesRoute,
} from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type {
  addTimeOff,
  listTimeOff,
  removeTimeOff,
  setMemberLocation,
  setMemberNotes,
} from "../../application/team-care";

export interface TeamCareRouteDeps {
  setMemberNotes: ReturnType<typeof setMemberNotes>;
  setMemberLocation: ReturnType<typeof setMemberLocation>;
  listTimeOff: ReturnType<typeof listTimeOff>;
  addTimeOff: ReturnType<typeof addTimeOff>;
  removeTimeOff: ReturnType<typeof removeTimeOff>;
}

const notOnTeam = () => notFound("not_found", "This person is not in your team");

export function mountTeamCareRoutes(app: Hono<AppEnv>, deps: TeamCareRouteDeps) {
  mountRoute(app, setMemberNotesRoute, async ({ caller, body }) => {
    assertCan(caller, body.businessId, "team.manage");
    const result = await deps.setMemberNotes(
      caller.userId,
      body.businessId,
      body.userId,
      body.notes,
    );
    if (result.ok) return result.value;
    throw notOnTeam();
  });

  mountRoute(app, setMemberLocationRoute, async ({ caller, body }) => {
    assertCan(caller, body.businessId, "team.manage");
    const result = await deps.setMemberLocation(
      caller.userId,
      body.businessId,
      body.userId,
      body.locationOn,
    );
    if (result.ok) return result.value;
    throw notOnTeam();
  });

  mountRoute(app, listTimeOffRoute, async ({ caller, params, query }) => {
    assertCan(caller, params.businessId, "job.view_all");
    return deps.listTimeOff(caller.userId, params.businessId, query.from);
  });

  mountRoute(app, addTimeOffRoute, async ({ caller, params, body }) => {
    assertCan(caller, params.businessId, "team.manage");
    const result = await deps.addTimeOff(caller.userId, params.businessId, body);
    if (result.ok) return result.value;
    if (result.error === "overlaps") {
      throw conflict("time_off_overlaps", "They are already off on one of these days");
    }
    if (result.error === "id_taken") {
      throw conflict("time_off_id_taken", "Other days off have this id");
    }
    throw notOnTeam();
  });

  mountRoute(app, removeTimeOffRoute, async ({ caller, params }) => {
    assertCan(caller, params.businessId, "team.manage");
    await deps.removeTimeOff(caller.userId, params.businessId, params.timeOffId);
  });
}

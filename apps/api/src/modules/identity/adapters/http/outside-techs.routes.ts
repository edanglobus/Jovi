// HTTP side of outside techs (B652, spec 2026-12-25-2200-job-by-link, b652.md). The definers check the
// rights again, live.
import {
  editOutsideTech as editOutsideTechRoute,
  listOutsideTechs as listOutsideTechsRoute,
  removeOutsideTech as removeOutsideTechRoute,
} from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound, validationFailed } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type {
  editOutsideTech,
  listOutsideTechs,
  removeOutsideTech,
} from "../../application/outside-techs";

export interface OutsideTechRouteDeps {
  listOutsideTechs: ReturnType<typeof listOutsideTechs>;
  editOutsideTech: ReturnType<typeof editOutsideTech>;
  removeOutsideTech: ReturnType<typeof removeOutsideTech>;
}

const conflicts = {
  already_member: "This phone number is of someone on your team",
  outside_tech_phone_taken: "Someone else you send jobs to has this phone number",
  has_open_job: "This person has an open job; take it back or close it first",
  open_balance: "There is money open with this person; settle up first",
};

function refuse(error: keyof typeof conflicts | "not_found"): never {
  if (error === "not_found") throw notFound("not_found", "You have no such outside tech");
  throw conflict(error, conflicts[error]);
}

export function mountOutsideTechRoutes(app: Hono<AppEnv>, deps: OutsideTechRouteDeps) {
  // Two rights: team.manage for the share, job.assign because the list is who can be sent a job.
  mountRoute(app, listOutsideTechsRoute, async ({ caller, query }) => {
    assertCan(caller, query.businessId, "team.manage");
    assertCan(caller, query.businessId, "job.assign");
    const result = await deps.listOutsideTechs(caller.userId, query);
    if (result.ok) return result.value;
    throw validationFailed([{ path: "cursor", message: "This cursor is not from this list" }]);
  });

  mountRoute(app, editOutsideTechRoute, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "team.manage");
    const result = await deps.editOutsideTech(caller.userId, { ...body, techId: params.techId });
    if (result.ok) return result.value;
    return refuse(result.error);
  });

  mountRoute(app, removeOutsideTechRoute, async ({ caller, params, query }) => {
    assertCan(caller, query.businessId, "team.erase");
    const result = await deps.removeOutsideTech(caller.userId, query.businessId, params.techId);
    if (!result.ok) refuse(result.error);
  });
}

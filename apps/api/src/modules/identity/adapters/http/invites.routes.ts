// HTTP side of tech invites (spec 2026-12-13-2005-tech-invites).
import { createInvite as createInviteRoute, joinInvite as joinInviteRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { createInvite, joinInvite } from "../../application/invites";

export interface InviteRouteDeps {
  createInvite: ReturnType<typeof createInvite>;
  joinInvite: ReturnType<typeof joinInvite>;
}

export function mountInviteRoutes(app: Hono<AppEnv>, deps: InviteRouteDeps) {
  mountRoute(app, createInviteRoute, async ({ caller, body }) => {
    assertCan(caller, body.businessId, "team.manage");
    const result = await deps.createInvite(caller.userId, body);
    if (result.ok) return result.value;
    throw conflict("already_member", "This phone is already in your team");
  });

  // signed_in: the tech has no business yet. Neither error names the business.
  mountRoute(app, joinInviteRoute, async ({ caller, body }) => {
    const result = await deps.joinInvite(caller.userId, body.token);
    if (result.ok) return result.value;
    if (result.error === "invite_expired") {
      throw conflict(
        "invite_expired",
        "This invite expired or was replaced. Ask the business for a new one",
      );
    }
    throw notFound("invite_not_found", "This invite link does not work for your phone number");
  });
}

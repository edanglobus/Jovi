// HTTP side of identity: one mountRoute per contract route.
import { createBusiness as createBusinessRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, validationFailed } from "../../../../platform/errors";
import { type AppEnv, mountRoute } from "../../../../platform/http";
import type { CreateBusinessError, createBusiness } from "../../application/create-business";
import { type InviteRouteDeps, mountInviteRoutes } from "./invites.routes";
import { type MemberRouteDeps, mountMemberRoutes } from "./members.routes";

export interface IdentityRouteDeps extends InviteRouteDeps, MemberRouteDeps {
  createBusiness: ReturnType<typeof createBusiness>;
}

const messages: Record<Exclude<CreateBusinessError, "unknown_time_zone">, string> = {
  business_id_taken: "This business id is already used. Make a new id and try again",
  phone_not_verified: "Sign in again with your phone number first",
  business_limit_reached: "You own the most businesses one person can have",
  phone_taken: "This phone number belongs to another person. Contact support",
};

export function mountIdentityRoutes(app: Hono<AppEnv>, deps: IdentityRouteDeps) {
  // signed_in, not a permission: a new owner has no business yet (spec 2026-12-13-1900).
  mountRoute(app, createBusinessRoute, async ({ caller, body }) => {
    const result = await deps.createBusiness(caller.userId, body);
    if (result.ok) return result.value;
    if (result.error === "unknown_time_zone") {
      // Intl knew the name but Postgres doesn't ("america/new_york"): still the caller's input.
      throw validationFailed([{ path: "timeZone", message: "Unknown time zone" }]);
    }
    throw conflict(result.error, messages[result.error]);
  });

  mountInviteRoutes(app, deps);
  mountMemberRoutes(app, deps);
}

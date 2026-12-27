// HTTP side of identity: one mountRoute per contract route.
import { createBusiness as createBusinessRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, validationFailed } from "../../../../platform/errors";
import { type AppEnv, mountRoute } from "../../../../platform/http";
import type { CreateBusinessError, createBusiness } from "../../application/create-business";
import { type AccountRouteDeps, mountAccountRoutes } from "./account.routes";
import { type AdminDoorRouteDeps, mountAdminDoorRoutes } from "./admin-door.routes";
import {
  type BusinessDetailsRouteDeps,
  mountBusinessDetailsRoutes,
} from "./business-details.routes";
import { type BusinessPlaceRouteDeps, mountBusinessPlaceRoutes } from "./business-places.routes";
import {
  type BusinessTaxRateRouteDeps,
  mountBusinessTaxRateRoutes,
} from "./business-tax-rate.routes";
import {
  type BusinessTimeZoneRouteDeps,
  mountBusinessTimeZoneRoutes,
} from "./business-time-zone.routes";
import { type EmailCodeRouteDeps, mountEmailCodeRoutes } from "./email-codes.routes";
import { type InviteRouteDeps, mountInviteRoutes } from "./invites.routes";
import { type MemberRouteDeps, mountMemberRoutes } from "./members.routes";
import { type MyBusinessesRouteDeps, mountMyBusinessesRoutes } from "./my-businesses.routes";
import { mountOutsideTechRoutes, type OutsideTechRouteDeps } from "./outside-techs.routes";
import { mountPasswordLoginRoutes, type PasswordLoginRouteDeps } from "./password-logins.routes";
import { mountSmsCodeRoutes, type SmsCodeRouteDeps } from "./sms-codes.routes";
import { mountSplitPercentRoutes, type SplitPercentRouteDeps } from "./split-percents.routes";
import { mountTeamCareRoutes, type TeamCareRouteDeps } from "./team-care.routes";
import { mountWebSessionRoutes, type WebSessionRouteDeps } from "./web-sessions.routes";

export interface IdentityRouteDeps
  extends AccountRouteDeps,
    AdminDoorRouteDeps,
    BusinessDetailsRouteDeps,
    BusinessPlaceRouteDeps,
    BusinessTaxRateRouteDeps,
    BusinessTimeZoneRouteDeps,
    EmailCodeRouteDeps,
    InviteRouteDeps,
    MemberRouteDeps,
    TeamCareRouteDeps,
    MyBusinessesRouteDeps,
    OutsideTechRouteDeps,
    PasswordLoginRouteDeps,
    SmsCodeRouteDeps,
    SplitPercentRouteDeps,
    WebSessionRouteDeps {
  createBusiness: ReturnType<typeof createBusiness>;
}

const messages: Record<Exclude<CreateBusinessError, "unknown_time_zone">, string> = {
  business_id_taken: "This business id is already used. Make a new id and try again",
  phone_not_verified: "Sign in again with your phone number first",
  business_limit_reached: "You own the most businesses one person can have",
  phone_taken: "This phone number is already used by another account",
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

  mountBusinessDetailsRoutes(app, deps);
  mountBusinessPlaceRoutes(app, deps);
  mountBusinessTaxRateRoutes(app, deps);
  mountBusinessTimeZoneRoutes(app, deps);
  mountInviteRoutes(app, deps);
  mountMemberRoutes(app, deps);
  mountTeamCareRoutes(app, deps);
  mountOutsideTechRoutes(app, deps);
  // New job business picker (B80): the caller's own businesses with names.
  mountMyBusinessesRoutes(app, deps);
  mountSplitPercentRoutes(app, deps);
  // Me > Login & security (B37): signed in, the caller's own login.
  mountPasswordLoginRoutes(app, deps);
  // Delete my account (B323): signed in, the caller's own account.
  mountAccountRoutes(app, deps);
  // May the caller open the admin page now (B680).
  mountAdminDoorRoutes(app, deps);
  // Public, outside /v1 (app.ts limits their body on /auth/*).
  mountSmsCodeRoutes(app, deps);
  mountEmailCodeRoutes(app, deps);
  mountWebSessionRoutes(app, deps);
}

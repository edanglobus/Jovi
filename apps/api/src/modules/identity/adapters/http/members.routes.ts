// HTTP side of people in a business (spec 2026-12-13-2205-disable-tech).
import { disableMember as disableMemberRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { disableMember } from "../../application/members";

export interface MemberRouteDeps {
  disableMember: ReturnType<typeof disableMember>;
}

export function mountMemberRoutes(app: Hono<AppEnv>, deps: MemberRouteDeps) {
  mountRoute(app, disableMemberRoute, async ({ caller, body }) => {
    assertCan(caller, body.businessId, "team.manage");
    const result = await deps.disableMember(caller.userId, body.businessId, body.userId);
    if (result.ok) return result.value;
    if (result.error === "not_a_technician") {
      throw conflict("not_a_technician", "Only a technician can be disabled");
    }
    throw notFound("not_found", "This person is not in your team");
  });
}

// HTTP side of people in a business (specs 2026-12-13-2205-disable-tech, 2026-12-15-0600-re-enable-tech,
// 2026-12-15-0635-team-list, 2026-12-19-0215-tech-leaves-business).
import {
  disableMember as disableMemberRoute,
  enableMember as enableMemberRoute,
  leaveBusiness as leaveBusinessRoute,
  listMembers as listMembersRoute,
} from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, assertMember, mountRoute } from "../../../../platform/http";
import type {
  disableMember,
  enableMember,
  leaveBusiness,
  listMembers,
  MemberChangeError,
} from "../../application/members";

export interface MemberRouteDeps {
  disableMember: ReturnType<typeof disableMember>;
  enableMember: ReturnType<typeof enableMember>;
  leaveBusiness: ReturnType<typeof leaveBusiness>;
  listMembers: ReturnType<typeof listMembers>;
}

function refuse(error: MemberChangeError): never {
  if (error === "protected_member") {
    throw conflict("protected_member", "This person can manage the business");
  }
  throw notFound("not_found", "This person is not in your team");
}

export function mountMemberRoutes(app: Hono<AppEnv>, deps: MemberRouteDeps) {
  mountRoute(app, listMembersRoute, async ({ caller, query }) => {
    assertCan(caller, query.businessId, "team.manage");
    return deps.listMembers(caller.userId, query.businessId);
  });

  mountRoute(app, disableMemberRoute, async ({ caller, body }) => {
    assertCan(caller, body.businessId, "team.manage");
    const result = await deps.disableMember(caller.userId, body.businessId, body.userId);
    if (result.ok) return result.value;
    return refuse(result.error);
  });

  mountRoute(app, enableMemberRoute, async ({ caller, body }) => {
    assertCan(caller, body.businessId, "team.manage");
    const result = await deps.enableMember(caller.userId, body.businessId, body.userId);
    if (result.ok) return result.value;
    return refuse(result.error);
  });

  // No key: the caller's own membership. The database checks the caller again, live.
  mountRoute(app, leaveBusinessRoute, async ({ caller, body }) => {
    assertMember(caller, body.businessId);
    const result = await deps.leaveBusiness(caller.userId, body.businessId);
    if (result.ok) return result.value;
    if (result.error === "last_manager") {
      throw conflict("last_manager", "No one else can manage this business");
    }
    throw notFound("not_found", "You are not in this business");
  });
}

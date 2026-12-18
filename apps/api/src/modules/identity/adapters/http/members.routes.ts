// HTTP side of people in a business (specs 2026-12-13-2205-disable-tech, 2026-12-15-0600-re-enable-tech,
// 2026-12-15-0635-team-list).
import {
  disableMember as disableMemberRoute,
  enableMember as enableMemberRoute,
  listMembers as listMembersRoute,
} from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type {
  disableMember,
  enableMember,
  listMembers,
  MemberChangeError,
} from "../../application/members";

export interface MemberRouteDeps {
  disableMember: ReturnType<typeof disableMember>;
  enableMember: ReturnType<typeof enableMember>;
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
}

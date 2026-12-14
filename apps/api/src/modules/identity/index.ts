// Module: identity. Businesses, users, roles and permissions. Publishes: TechnicianAdded.
// This file is the only public door into the module. Other modules import from here only.
import type { Db } from "../../platform/db";
import { hashInviteToken, newInviteToken } from "./adapters/crypto/invite-token";
import { createBusinessesRepo } from "./adapters/db/businesses.repo";
import { createInvitesRepo } from "./adapters/db/invites.repo";
import { createMembersRepo } from "./adapters/db/members.repo";
import { mountIdentityRoutes } from "./adapters/http/identity.routes";
import { createBusiness } from "./application/create-business";
import { createInvite, joinInvite } from "./application/invites";
import { disableMember } from "./application/members";
import type { JobTypesLoader } from "./application/ports";

export type { JobTypesLoader };
export { mountIdentityRoutes };

export function createIdentityModule(deps: { db: Db; jobTypes: JobTypesLoader }) {
  const invites = {
    invites: createInvitesRepo(deps.db),
    newToken: newInviteToken,
    hashToken: hashInviteToken,
  };
  return {
    createInvite: createInvite(invites),
    joinInvite: joinInvite(invites),
    disableMember: disableMember({ members: createMembersRepo(deps.db) }),
    createBusiness: createBusiness({
      businesses: createBusinessesRepo(deps.db),
      jobTypes: deps.jobTypes,
    }),
  };
}

// Module: identity. Businesses, users, roles and permissions. Publishes: TechnicianAdded.
// This file is the only public door into the module. Other modules import from here only.
import type { Db } from "../../platform/db";
import { createBusinessesRepo } from "./adapters/db/businesses.repo";
import { mountIdentityRoutes } from "./adapters/http/identity.routes";
import { createBusiness } from "./application/create-business";
import type { JobTypesLoader } from "./application/ports";

export type { JobTypesLoader };
export { mountIdentityRoutes };

export function createIdentityModule(deps: { db: Db; jobTypes: JobTypesLoader }) {
  return {
    createBusiness: createBusiness({
      businesses: createBusinessesRepo(deps.db),
      jobTypes: deps.jobTypes,
    }),
  };
}

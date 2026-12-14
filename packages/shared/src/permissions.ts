import { z } from "zod";

/**
 * Actions a role can hold (product-spec 8.6 matrix). Code checks these, never role names.
 * Same list as the DB catalog `identity.permissions`; a test in apps/api keeps them equal.
 */
export const permissionKeys = [
  "job.create",
  "job.assign",
  "job.view_all",
  "job.accept",
  "job.update_status",
  "job.close",
  "job.change_amount_after_close",
  "job.cancel",
  "customer.view",
  "balance.view_all",
  "balance.view_own",
  "settlement.manage",
  "analytics.view_all",
  "export.run",
  "import.run",
  "team.manage",
  "business.manage",
] as const;

export type PermissionKey = (typeof permissionKeys)[number];

export const permissionKeySchema = z.enum(permissionKeys);

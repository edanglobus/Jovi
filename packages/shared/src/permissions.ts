import { z } from "zod";

/**
 * Actions a role can hold (product-spec 8.6 matrix). Code checks these, never role names.
 * Same list as the DB catalog `identity.permissions`; a test in apps/api keeps them equal.
 */
export const permissionKeys = [
  "job.create",
  // B435: a tech adds a job for a business they work for, and holds it at once.
  "job.add_own",
  "job.assign",
  "job.view_all",
  "job.accept",
  "job.update_status",
  "job.close",
  "job.change_amount_after_close",
  "job.cancel",
  "customer.view",
  // B503: change a saved customer. Needs customer.view too.
  "customer.edit",
  "customer.erase",
  "balance.view_all",
  "balance.view_own",
  "settlement.manage",
  "analytics.view_all",
  "export.run",
  "import.run",
  "team.manage",
  "team.erase",
  "business.manage",
] as const;

export type PermissionKey = (typeof permissionKeys)[number];

export const permissionKeySchema = z.enum(permissionKeys);

/** A person's businesses and their actions in each, as the access token's claim says (ADR 0010). */
export type BusinessActions = Readonly<Record<string, readonly PermissionKey[]>>;

/** Does the person add jobs in this business as its tech (B436)? Someone who creates jobs there runs it. */
export function worksForBusiness(businesses: BusinessActions, businessId: string): boolean {
  const actions = businesses[businessId] ?? [];
  return actions.includes("job.add_own") && !actions.includes("job.create");
}

const businessIdSchema = z.uuid();

/** Only known keys count. Anything else in the claim is dropped, never trusted. */
function readActions(claim: unknown): PermissionKey[] {
  if (!Array.isArray(claim)) return [];
  return claim.flatMap((key) => {
    const parsed = permissionKeySchema.safeParse(key);
    return parsed.success ? [parsed.data] : [];
  });
}

/**
 * Reads the token's `businesses` claim. Only business ids that are UUIDs count, in a
 * null-prototype map so no key reaches Object's. The API reads it after checking the token;
 * the app reads it only to choose what to show.
 */
export function readBusinessesClaim(claim: unknown): Record<string, PermissionKey[]> {
  const businesses: Record<string, PermissionKey[]> = Object.create(null);
  if (typeof claim !== "object" || claim === null || Array.isArray(claim)) return businesses;
  for (const [id, keys] of Object.entries(claim)) {
    if (businessIdSchema.safeParse(id).success) businesses[id] = readActions(keys);
  }
  return businesses;
}

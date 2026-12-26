// The business of a page whose address may name one (B708). Not in `business.ts`: that is in the first load.
import { type BusinessActions, isUuid } from "@jovi/shared";
import { viewAllBusiness } from "./business";

/**
 * `named` is the address's `business`; with none, the first business where the person sees every job.
 * null for a bad one: never another business in its place. A named one isn't checked for `job.view_all`:
 * the page asks for `job.close`, and the API checks every call.
 */
export function pageBusiness(businesses: BusinessActions, named: unknown): string | null {
  if (named === undefined) return viewAllBusiness(businesses);
  return typeof named === "string" && isUuid(named) ? named : null;
}

// The setup steps' addresses (B322) and the business they act on (B291). The first load holds this
// file, so what only a page needs is in business-steps.ts and job-types-steps.ts.
import {
  type BusinessActions,
  isUuid,
  type PermissionKey,
  type TradePackKey,
  tradePackKeys,
} from "@jovi/shared";

/** Steps the web's setup has. */
export const SETUP_STEP_COUNT = 5;

/** Step 1, the trade. A person with no business gets it at any other path too. */
export const SETUP_PATH = "/setup";
/** Step 2: makes the business, or edits the saved one. */
export const SETUP_BUSINESS_PATH = "/setup/business";
/** Step 3. */
export const SETUP_JOB_TYPES_PATH = "/setup/job-types";
/** Step 4 (B472): techs or alone, and the default tech share. */
export const SETUP_TECHS_PATH = "/setup/techs";
/** Step 5 (B290): invite the first tech. */
export const SETUP_INVITE_PATH = "/setup/invite";
/** After the last step (B472): what was set up. */
export const SETUP_READY_PATH = "/setup/ready";

/** The business a step acts on (B291). */
export interface SetupSearch {
  businessId?: string;
}

/** Keeps `businessId` only when it is a uuid, in lower case as the token has it; else it is missing. */
export function setupSearch(search: Record<string, unknown>): SetupSearch {
  const { businessId } = search;
  return typeof businessId === "string" && isUuid(businessId)
    ? { businessId: businessId.toLowerCase() }
    : {};
}

/** Step 2 of a new business: the picked trade and the id it gets, so a reload keeps both. */
export interface SetupBusinessSearch extends SetupSearch {
  trade?: TradePackKey;
}

export function setupBusinessSearch(search: Record<string, unknown>): SetupBusinessSearch {
  const trade = tradePackKeys.find((key) => key === search.trade);
  return { ...(trade && { trade }), ...setupSearch(search) };
}

/**
 * `alone`: the owner said they work alone. The API has no such field, so only the address holds it: a
 * reload keeps it, but an address without it shows the saved share and invites, as for an owner with
 * techs. That is only a row too many, and true; saving the answer needs an API change.
 */
export interface SetupReadySearch extends SetupSearch {
  alone?: true;
}

export const setupReadySearch = (search: Record<string, unknown>): SetupReadySearch => ({
  ...setupSearch(search),
  ...(search.alone === true && { alone: true }),
});

/**
 * The business a setup step acts on: `wanted` if the token holds it with every action, never another
 * (a stale link must not land in the wrong business). No `wanted`: the only one with them.
 */
export function setupBusiness(
  businesses: BusinessActions,
  wanted: string | undefined,
  ...actions: PermissionKey[]
): string | null {
  const mayIn = (id: string) => actions.every((action) => businesses[id]?.includes(action));
  if (wanted !== undefined) return mayIn(wanted) ? wanted : null;
  const held = Object.keys(businesses).filter(mayIn);
  return held.length === 1 ? (held[0] ?? null) : null;
}

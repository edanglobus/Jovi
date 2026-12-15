// Which business an owner page shows (B100, B104, B105, B106). Plain so it is tested without a browser.
import type { BusinessActions, PermissionKey } from "@jovi/shared";

/** The first business, by id, where the person has every one of `actions`. Display only. */
export const firstBusinessWith = (
  businesses: BusinessActions,
  actions: readonly PermissionKey[],
): string | null =>
  Object.entries(businesses)
    .filter(([, held]) => actions.every((action) => held.includes(action)))
    .map(([id]) => id)
    .sort()[0] ?? null;

/** The first business, by id, whose actions hold `action` (default: sees every job, as the phone). */
export const viewAllBusiness = (
  businesses: BusinessActions,
  action: PermissionKey = "job.view_all",
): string | null => firstBusinessWith(businesses, [action]);

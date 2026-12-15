// Which business an owner page shows (B100, B104). Plain so it is tested without a browser.
import type { BusinessActions, PermissionKey } from "@jovi/shared";

/** The first business, by id, whose actions hold `action` (default: sees every job, as the phone). */
export const viewAllBusiness = (
  businesses: BusinessActions,
  action: PermissionKey = "job.view_all",
): string | null =>
  Object.entries(businesses)
    .filter(([, actions]) => actions.includes(action))
    .map(([id]) => id)
    .sort()[0] ?? null;

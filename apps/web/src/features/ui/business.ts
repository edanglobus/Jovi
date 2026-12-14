// Which business an owner page shows (B100, B104). Plain so it is tested without a browser.
import type { BusinessActions } from "@jovi/shared";

/** The first business, by id, where the person sees every job (as the phone). */
export const viewAllBusiness = (businesses: BusinessActions): string | null =>
  Object.entries(businesses)
    .filter(([, actions]) => actions.includes("job.view_all"))
    .map(([id]) => id)
    .sort()[0] ?? null;

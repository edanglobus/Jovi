// The import page's address. In the first load, so nothing else goes here.
import { isUuid } from "@jovi/shared";

export const IMPORT_JOBS_PATH = "/jobs/import";

export interface ImportSearch {
  /** The business to import into; left out: the first one where the person may. */
  businessId?: string;
  /** Opened from setup: Done goes back there. */
  from?: "setup";
}

export function importSearch(search: Record<string, unknown>): ImportSearch {
  const { businessId, from } = search;
  return {
    ...(typeof businessId === "string" &&
      isUuid(businessId) && { businessId: businessId.toLowerCase() }),
    ...(from === "setup" && { from }),
  };
}

export const importJobsHref = (businessId: string, from?: ImportSearch["from"]) =>
  `${IMPORT_JOBS_PATH}?${new URLSearchParams({ businessId, ...(from && { from }) })}`;

// Which business a new job goes to (ADR 0010: create bodies name the business).
import type { BusinessActions } from "@jovi/shared";

/**
 * The first business, by id, where the person may create jobs; null hides New job. Sorted so
 * the pick never changes between opens. A picker for more than one comes with B80.
 */
export function jobBusinessId(businesses: BusinessActions): string | null {
  const ids = Object.keys(businesses)
    .filter((id) => businesses[id]?.includes("job.create"))
    .sort();
  return ids[0] ?? null;
}

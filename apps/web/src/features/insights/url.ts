// The search of the Insights URLs (B189, B190). A file of its own: the routes need it in the first load.

// Months in the URL are yyyy-mm.
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
export const isMonth = (value: unknown): value is string =>
  typeof value === "string" && MONTH.test(value);

/** The `/insights` route's search: `month` only when it is a yyyy-mm month (B189). */
export const insightsSearch = (search: Record<string, unknown>): { month?: string } =>
  isMonth(search.month) ? { month: search.month } : {};

/** This month at one month, e.g. "/insights?month=2026-11". */
export const insightsHref = (month: string) => `/insights?month=${month}`;

/** The route's search: only the strings; `compareMonths` checks they are months. */
export const compareSearch = (
  search: Record<string, unknown>,
): { month?: string; with?: string } => ({
  ...(typeof search.month === "string" && { month: search.month }),
  ...(typeof search.with === "string" && { with: search.with }),
});

/**
 * The route's search: a year (only a number or a string; `archiveYear` checks it), and where the page
 * was opened from, for its breadcrumb and the side menu.
 */
export const archiveSearch = (
  search: Record<string, unknown>,
): { year?: number | string; from?: "money" } => ({
  ...((typeof search.year === "number" || typeof search.year === "string") && {
    year: search.year,
  }),
  ...(search.from === "money" && { from: "money" }),
});

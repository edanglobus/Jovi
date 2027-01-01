// Find (B911, B934): what the one field asks for and which jobs of the answer show, the same on the web and the phone.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look
import type { JobListItem, JobSearchPage } from "./contract/jobs";
import { oneLine } from "./control-characters";
import { fieldOfTyped } from "./new-job-customer";

const LEAST_TYPED = 2;
/** The API takes no more; a pasted text is cut. */
const MOST_TYPED = 100;
/** `searchCustomers` finds a phone from this many digits. */
const LEAST_DIGITS = 4;
const JOBS_SHOWN = 5;
/** Enough to put the open jobs first. */
export const FIND_JOBS_ASKED = 50;
export const FIND_CUSTOMERS_ASKED = 4;

/** What to look for; null: too little typed. A number goes as its digits, so its dashes don't matter. */
export function findAsk(typed: string): string | null {
  const text = oneLine(typed).slice(0, MOST_TYPED).trim();
  const digits = text.replace(/\D/g, "");
  const isNumber = /^[\d\s().+-]+$/.test(text) && digits.length >= LEAST_DIGITS;
  if (isNumber) return digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  return text.length >= LEAST_TYPED ? text : null;
}

/** Nothing fits: what was typed starts the new job, in the field it belongs to (B958). */
export function newCustomerOf(typed: string): {
  field: ReturnType<typeof fieldOfTyped>;
  phone: string | null;
  name: string | null;
  address: string | null;
} {
  const text = oneLine(typed).slice(0, MOST_TYPED).trim();
  const field = fieldOfTyped(text);
  const inField = (one: typeof field) => (one === field ? text : null);
  return { field, phone: inField("phone"), name: inField("name"), address: inField("address") };
}

const isOver = ({ status }: Pick<JobListItem, "status">) =>
  status === "done" || status === "canceled";

/** The open ones first, the soonest first: a call is almost always about one. `more`: how many more fit. */
export function foundJobs(page: JobSearchPage | undefined) {
  const all = page?.items ?? [];
  const inOrder = [...all.filter((job) => !isOver(job)).reverse(), ...all.filter(isOver)];
  const shown = inOrder.slice(0, JOBS_SHOWN);
  const total = page?.totals.reduce((sum, { jobs }) => sum + jobs, 0) ?? 0;
  return { shown, more: Math.max(0, total - shown.length) };
}

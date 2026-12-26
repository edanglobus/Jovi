// Add a job (B436): a tech adds a job for a business they work for. Who it can be for, what another business
// changes, the body and the button, as plain rules over New job's form (./form.ts).
// Spec: agent-os/specs/2026-12-24-0600-phone-tech-adds-job
import {
  type addOwnJob,
  type BusinessActions,
  businessClock,
  businessTimeToUtc,
  type JobType,
  type RandomBytes,
  uuidv7,
  worksForBusiness,
} from "@jovi/shared";
import type { z } from "zod";
import { type TextKey, t } from "../../i18n";
import { type NewJobDraft, toCreateBody } from "./form";

export interface WorkFor {
  id: string;
  name: string;
  timeZone: string;
}

/** The businesses a job can be for: in the token and on the schedule, and not one the person runs. */
export const jobsCanBeFor = (
  businesses: BusinessActions,
  onSchedule: readonly WorkFor[] | undefined,
): WorkFor[] | undefined => onSchedule?.filter((one) => worksForBusiness(businesses, one.id));

/** 5:15 PM stays 5:15 PM in the other business's zone. */
function movedTime(scheduledAt: string, from: string, to: string): string {
  const { day, minute } = businessClock(new Date(scheduledAt), from);
  return businessTimeToUtc(day, minute, to).toISOString();
}

/** Another business, or none: its job types and their fields go, what is about the customer stays. */
export function withBusiness(draft: NewJobDraft, business: WorkFor | null): NewJobDraft {
  if (draft.businessId === (business?.id ?? null)) return draft;
  const next = { ...draft, businessId: business?.id ?? null, jobTypeId: null, customFields: {} };
  const { scheduledAt, pickedZone } = draft;
  if (!business) return next;
  // Picked by hand after a refusal: what was typed is for this one now.
  next.refused = false;
  // With no business in between, the zone it was picked in still says which clock was meant.
  if (!scheduledAt || !pickedZone) return next;
  return {
    ...next,
    scheduledAt: movedTime(scheduledAt, pickedZone, business.timeZone),
    pickedZone: business.timeZone,
  };
}

/** The picked business refused the tech: what was typed was meant for it, so no other is named by itself. */
export const afterRefusal = (draft: NewJobDraft): NewJobDraft => ({
  ...withBusiness(draft, null),
  refused: true,
});

/** The pick once the list is known: a business the tech left goes, and the only one is named by itself. */
export function settledPick(draft: NewJobDraft, list: readonly WorkFor[]): NewJobDraft {
  if (list.some((one) => one.id === draft.businessId)) return draft;
  const only = !draft.refused && list.length === 1 ? list[0] : undefined;
  return withBusiness(draft, only ?? null);
}

/**
 * A change after a send with no answer: that job may be saved as it was, and its id would answer it
 * again. So this is a new job, and `sent` keeps the first one for the undo (./own-job-send.ts).
 */
export function renewed(
  before: NewJobDraft,
  after: NewJobDraft,
  randomBytes: RandomBytes,
): NewJobDraft {
  const isSent = before.sent !== null && before.sent.jobId === before.id;
  if (!isSent || JSON.stringify(after) === JSON.stringify(before)) return after;
  return { ...after, id: uuidv7({ randomBytes }) };
}

/** What was typed, back after Undo: a new job, and the business is picked again. */
export const afterUndo = (draft: NewJobDraft, randomBytes: RandomBytes): NewJobDraft => ({
  ...withBusiness(draft, null),
  id: uuidv7({ randomBytes }),
  sent: null,
});

/** The Add a job body. Call after `formProblems` is empty. */
export function toOwnBody(
  draft: NewJobDraft,
  options: { businessId: string; jobType: JobType; allowOpenJob: boolean },
): z.input<typeof addOwnJob.body> {
  // The owner's to set: the API has no such fields here.
  const {
    leadSource: _source,
    urgent: _urgent,
    durationMinutes: _length,
    taxBasisPoints: _tax,
    ...body
  } = toCreateBody(draft, options);
  return body;
}

export type BusinessesState = "loading" | "offline" | "failed" | "ready";

/** The line in place of the businesses; null: they show. */
export function businessesLine(
  list: readonly WorkFor[] | undefined,
  state: BusinessesState,
): TextKey | null {
  if (list && list.length > 0) return null;
  if (state === "loading") return "addJob.businesses.loading";
  if (state === "ready") return "addJob.businesses.none";
  return state === "offline" ? "addJob.businesses.offline" : "addJob.businesses.failed";
}

export function sendLabel(business: WorkFor | null, openJob: boolean): string {
  if (!business) return t("addJob.pickFirst");
  return openJob ? t("addJob.sendAnyway") : t("addJob.send", { name: business.name });
}

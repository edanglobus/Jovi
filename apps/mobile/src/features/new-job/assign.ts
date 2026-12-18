// New job from a calendar slot: the tech kept in the draft, Create job then assignJob, and the
// overlap dialog on 409 tech_busy (F11). The API decides; this only sends and sorts the answers.
// Spec: agent-os/specs/2026-12-15-0110-calendar-slot-new-job
import {
  type ApiResult,
  assignJob,
  type Calendar,
  createJob,
  DEFAULT_LOCALE,
  formatTime,
  type JobType,
} from "@jovi/shared";
import { t } from "../../i18n";
import { type NewJobDraft, toCreateBody, withStreet } from "./form";
import { outcomeOf, type SendOutcome } from "./send";

/** New job's route params from a slot; no tech without `job.assign` or for Unassigned. */
export interface SlotParams {
  businessId: string;
  scheduledAt: string;
  techId?: string | undefined;
  techName?: string | undefined;
}

/** The slot's time and tech replace the draft's; everything else typed stays. */
export function draftFromSlot(draft: NewJobDraft, slot: SlotParams): NewJobDraft {
  const timed: NewJobDraft = { ...draft, when: "scheduled", scheduledAt: slot.scheduledAt };
  return slot.techId && slot.techName
    ? { ...timed, assignTo: { id: slot.techId, name: slot.techName }, who: "assign" }
    : clearTech(timed);
}

/** New job's route params from a customer card (B84). */
export interface CustomerParams {
  businessId: string;
  phone: string;
  name?: string | undefined;
  address?: string | undefined;
}

/** The card's customer, only when the person may create jobs in its business; else nothing is filled. */
export function customerFromParams(
  params: Partial<CustomerParams>,
  businesses: Record<string, readonly string[]>,
): CustomerParams | undefined {
  const { businessId, phone, name, address } = params;
  if (!businessId || !phone || !businesses[businessId]?.includes("job.create")) return undefined;
  return { businessId, phone, name, address };
}

/** The customer's phone, name and street replace the draft's; the apt note belonged to the old address. */
export const draftFromCustomer = (draft: NewJobDraft, customer: CustomerParams): NewJobDraft => ({
  ...withStreet(draft, customer.address ?? ""),
  phone: customer.phone,
  customerName: customer.name ?? "",
  aptNote: "",
});

/**
 * The draft New job starts from: the saved one (or a new one), then the customer's phone, name
 * and address, then the slot's time and tech.
 * A tech kept from an earlier slot stays (shown with its X, spec "Hand-off"), but only while the
 * person may still assign here: without `job.assign` it is dropped, so no assign is sent.
 */
export function draftOnOpen(
  draft: NewJobDraft,
  open: {
    slot?: SlotParams | undefined;
    customer?: CustomerParams | undefined;
    canAssign: boolean;
    canAccept?: boolean;
  },
): NewJobDraft {
  const filled = open.customer ? draftFromCustomer(draft, open.customer) : draft;
  const start = open.slot ? draftFromSlot(filled, open.slot) : filled;
  const kept = open.canAssign || !start.assignTo ? start : clearTech(start);
  // I'll take it kept from when the person could still take jobs here.
  return open.canAccept === false && kept.who === "self" ? { ...kept, who: "all" } : kept;
}

/** The kept tech of the Assign directly row; null: the row is not shown. */
export const whoGetsIt = (
  draft: NewJobDraft,
): { option: "assign_directly"; name: string } | null =>
  draft.assignTo ? { option: "assign_directly", name: draft.assignTo.name } : null;

/** The X on Assign directly: the tech goes and, if it was chosen, Send to all is. */
export const clearTech = (draft: NewJobDraft): NewJobDraft => ({
  ...draft,
  assignTo: null,
  who: draft.who === "assign" ? "all" : draft.who,
});

export type AssignOutcome =
  | SendOutcome
  /** 409 tech_busy: show the overlap dialog. */
  | { kind: "tech_busy"; busyJobIds: string[] }
  /** The job is created; the assign did not reach the API. Try again sends only the assign. */
  | { kind: "assign_offline" }
  | { kind: "assign_failed"; error: { code: string; message: string } }
  /** "Pick another tech": New job closes, the job stays Unassigned. */
  | { kind: "closed" };

type Input = { params?: { jobId: string }; body: Record<string, unknown> };
/** `api.call` from features/auth; tests pass a fake. */
export type CallApi = (
  route: typeof createJob | typeof assignJob,
  input: Input,
) => Promise<ApiResult<unknown>>;

function assignOutcomeOf(result: ApiResult<unknown>): AssignOutcome {
  if (result.ok) return { kind: "created" };
  const { code, message, details } = result.error;
  if (code === "tech_busy") {
    const busyJobIds = (details ?? []).filter((d) => d.path === "busyJobIds").map((d) => d.message);
    return { kind: "tech_busy", busyJobIds };
  }
  if (code === "service_unavailable") return { kind: "assign_offline" };
  return { kind: "assign_failed", error: { code, message } };
}

/**
 * Create job, then assign it when the draft has a tech. The created job and tech are kept, so
 * "anyway" and Try again send only the assign and never make a second job.
 */
export function createAssignFlow(options: {
  call: CallApi;
  businessId: string;
  /** After Create job succeeded, before the assign: the screen clears the draft here. */
  onJobCreated?: () => Promise<void>;
}) {
  const { call, businessId } = options;
  let pending: { jobId: string; techId: string } | null = null;

  async function assign(allowOverlap: boolean): Promise<AssignOutcome> {
    if (!pending) return { kind: "created" };
    const { jobId, techId } = pending;
    const outcome = assignOutcomeOf(
      await call(assignJob, { params: { jobId }, body: { businessId, techId, allowOverlap } }),
    );
    if (outcome.kind === "created") pending = null;
    return outcome;
  }

  return {
    async create(
      draft: NewJobDraft,
      job: { jobType: JobType; allowOpenJob?: boolean },
    ): Promise<AssignOutcome> {
      const body = toCreateBody(draft, { businessId, ...job });
      const outcome = outcomeOf(await call(createJob, { body }));
      if (outcome.kind !== "created") return outcome;
      await options.onJobCreated?.();
      if (!draft.assignTo) return outcome;
      pending = { jobId: draft.id, techId: draft.assignTo.id };
      return assign(false);
    },
    assignAnyway: () => assign(true),
    tryAgain: () => assign(false),
    pickAnotherTech(): AssignOutcome {
      pending = null;
      return { kind: "closed" };
    },
  };
}

export type AssignFlow = ReturnType<typeof createAssignFlow>;

const MINUTE_MS = 60_000;

/** "4:30–5:30 PM"; both periods when they differ ("11:30 AM–12:30 PM"). */
function rangeText(start: Date, end: Date, timeZone: string): string {
  const from = formatTime(start, { locale: DEFAULT_LOCALE, timeZone });
  const to = formatTime(end, { locale: DEFAULT_LOCALE, timeZone });
  const period = (text: string) => text.split(" ")[1];
  const shortFrom = period(from) === period(to) ? from.split(" ")[0] : from;
  return `${shortFrom}–${to}`;
}

/** "1 hour", "2 hours", "45 min", "1 hr 30 min". */
export function lengthText(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return t("newJob.length.minutes", { minutes: rest });
  if (rest > 0) return t("newJob.length.hoursMinutes", { hours, minutes: rest });
  return t(hours === 1 ? "newJob.length.hours" : "newJob.length.hoursMany", { hours });
}

/** The overlap dialog's words: the first busy job found in the held calendar, else the short form. */
export function overlapDialog(input: {
  techName: string;
  /** I'll take it: "You" words, and always the short body. */
  self?: boolean;
  busyJobIds: readonly string[];
  calendar: Calendar | undefined;
  scheduledAt: string;
  durationMinutes: number;
}): { title: string; body: string; pickAnother: string; anyway: string } {
  const name = input.techName;
  if (input.self) {
    return {
      title: t("newJob.overlap.self.title"),
      body: t("newJob.overlap.self.short"),
      pickAnother: t("newJob.overlap.pickAnother"),
      anyway: t("newJob.overlap.self.anyway"),
    };
  }
  const busy = input.calendar?.jobs.find((job) => input.busyJobIds.includes(job.id));
  const words = {
    title: t("newJob.overlap.title", { name }),
    pickAnother: t("newJob.overlap.pickAnother"),
    anyway: t("newJob.overlap.anyway", { name }),
  };
  if (!busy || !input.calendar) return { ...words, body: t("newJob.overlap.short", { name }) };
  const busyStart = new Date(busy.start);
  const busyEnd = new Date(busyStart.getTime() + busy.minutes * MINUTE_MS);
  const start = Date.parse(input.scheduledAt);
  const end = start + input.durationMinutes * MINUTE_MS;
  const shared = Math.min(end, busyEnd.getTime()) - Math.max(start, busyStart.getTime());
  const body = t("newJob.overlap.body", {
    name,
    job: busy.jobType.name,
    range: rangeText(busyStart, busyEnd, input.calendar.timeZone),
    length: lengthText(input.durationMinutes),
    overlap: lengthText(Math.max(0, Math.round(shared / MINUTE_MS))),
  });
  return { ...words, body };
}

/** Under Create job when the job exists but the assign failed: the API's own words. */
export const assignFailedNote = (
  techName: string,
  error: { code: string; message: string },
): string =>
  t("newJob.assign.failed", { name: techName, message: error.message || t("errors.general") });

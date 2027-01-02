// New job from a calendar slot: the tech kept in the draft, Create job then assignJob, and the
// overlap dialog on 409 tech_busy (F11). The API decides; this only sends and sorts the answers.
// Spec: agent-os/specs/2026-12-15-0110-calendar-slot-new-job
import {
  type ApiResult,
  assignJob,
  createJob,
  type JobType,
  type RandomBytes,
  typedPhone,
  uuidv7,
} from "@jovi/shared";
import { t } from "../../i18n";
import { lengthText, overlapDialog } from "../job-time";
import { lookupPhone, type NewJobDraft, toCreateBody, withStreet } from "./form";
import { outcomeOf, type SendOutcome } from "./send";
import { withTech, withWho } from "./who";

// Moved to job-time (B273, Edit job uses them too); kept here for New job's callers.
export { lengthText, overlapDialog };

/** New job's route params from a slot; no tech without `job.assign` or for Needs a tech. */
export interface SlotParams {
  businessId: string;
  scheduledAt: string;
  techId?: string | undefined;
  techName?: string | undefined;
}

/** Nobody by name: one tech and a few techs go back to Everyone free. */
const withoutTech = (draft: NewJobDraft): NewJobDraft =>
  draft.who === "assign" || draft.who === "pick"
    ? withWho(draft, "all")
    : { ...draft, assignTo: null };

/** The slot's time and tech replace the draft's; everything else typed stays. */
export function draftFromSlot(draft: NewJobDraft, slot: SlotParams): NewJobDraft {
  const timed: NewJobDraft = { ...draft, when: "scheduled", scheduledAt: slot.scheduledAt };
  return slot.techId && slot.techName
    ? withTech(timed, { id: slot.techId, name: slot.techName })
    : withoutTech(timed);
}

/** New job's route params from a customer card (B84), or what was typed in Find (B958): then one of the three. */
export interface CustomerParams {
  businessId: string;
  phone?: string | undefined;
  name?: string | undefined;
  address?: string | undefined;
}

/** The card's customer, only when the person may create jobs in its business; else nothing is filled. */
export function customerFromParams(
  params: Partial<CustomerParams>,
  businesses: Record<string, readonly string[]>,
): CustomerParams | undefined {
  const { businessId, phone, name, address } = params;
  if (!businessId || !(phone || name || address) || !businesses[businessId]?.includes("job.create"))
    return undefined;
  return { businessId, phone, name, address };
}

/**
 * The customer's phone, name and street replace the draft's. What was typed for another customer goes,
 * since a gate code must never reach the wrong job, and it is another job: a new id. The same number:
 * the draft stays as it is.
 */
export function draftFromCustomer(
  draft: NewJobDraft,
  customer: CustomerParams,
  /** expo-crypto's on the phone, which has no global crypto. */
  randomBytes?: RandomBytes,
): NewJobDraft {
  const phone = customer.phone ?? "";
  const typed = lookupPhone(draft.phone);
  if (typed !== null && typed === lookupPhone(phone)) return draft;
  // A job already sent may be made, so its id is never used for this one.
  const isAnotherJob = draft.phone.trim() !== "" || draft.sentFor !== null;
  return {
    ...withStreet(draft, customer.address ?? ""),
    id: isAnotherJob ? uuidv7(randomBytes ? { randomBytes } : {}) : draft.id,
    phone: typedPhone(phone),
    customerName: customer.name ?? "",
    aptNote: "",
    customerEmail: "",
    notes: "",
    price: "",
    isOwnPrice: false,
    customFields: {},
    leadSource: null,
    isOwnSource: false,
    urgent: false,
    sentFor: null,
  };
}

/**
 * The draft New job starts from: the saved one (or a new one), then the customer's phone, name
 * and address, then the slot's time and tech. A slot of the caller opens as Me.
 * A tech kept from an earlier slot stays, but only while the person may still assign here: without
 * `job.assign` the tech and the choice are dropped, so nothing but the job is sent.
 */
export function draftOnOpen(
  draft: NewJobDraft,
  open: {
    slot?: SlotParams | undefined;
    customer?: CustomerParams | undefined;
    canAssign: boolean;
    canAccept?: boolean;
    /** The person who opens it. */
    selfId?: string;
    randomBytes?: RandomBytes;
  },
): NewJobDraft {
  const { slot, customer, canAssign, canAccept, selfId, randomBytes } = open;
  const filled = customer ? draftFromCustomer(draft, customer, randomBytes) : draft;
  const start = slot ? draftFromSlot(filled, slot) : filled;
  if (!canAssign) return withWho(withoutTech(start), "all");
  const kept =
    start.assignTo && start.assignTo.id === selfId
      ? { ...start, assignTo: null, who: start.who === "assign" ? ("self" as const) : start.who }
      : start;
  // Me, kept from when the person could still take jobs here.
  return canAccept === false && kept.who === "self" ? withWho(kept, "all") : kept;
}

export type AssignOutcome =
  | SendOutcome
  /** 409 tech_busy: show the overlap dialog. */
  | { kind: "tech_busy"; busyJobIds: string[] }
  /** The job is created; the assign did not reach the API. Try again sends only the assign. */
  | { kind: "assign_offline" }
  | { kind: "assign_failed"; error: { code: string; message: string } }
  /** "Pick another tech": New job closes, the job still needs a tech. */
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
    /** A job that is made already, to this person. */
    take(job: { jobId: string; techId: string }): Promise<AssignOutcome> {
      pending = job;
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

/** Under Create job when the job exists but the assign failed: the API's own words. */
export const assignFailedNote = (
  techName: string,
  error: { code: string; message: string },
): string =>
  t("newJob.assign.failed", { name: techName, message: error.message || t("errors.general") });

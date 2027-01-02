// What the jobs use cases need from the outside. Adapters implement these.
import type {
  AddressPlace,
  AddressSuggestion,
  Board,
  Calendar,
  CanceledJob,
  Cents,
  CloseResult,
  Customer,
  CustomerLines,
  CustomFields,
  Estimate,
  EstimateDecision,
  EstimateLineInput,
  FieldDefinition,
  FreeTechs,
  HandDecisionWay,
  ImportFileProblem,
  Job,
  JobClose,
  JobDetail,
  JobHistoryEvent,
  JobImport,
  JobPercent,
  JobSearchPage,
  JobSearchRow,
  JobsTablePage,
  JobsTableRow,
  JobType,
  JobTypePercent,
  JobWork,
  LeadSource,
  MoneyParty,
  MovableStatus,
  MySchedule,
  MyThanks,
  PartLine,
  PaymentMethod,
  PhoneE164,
  ResolvedAddress,
  SavedFilter,
  SavedJobFilters,
  StatusPoint,
} from "@jovi/shared";
import type { SplitView } from "../../ledger";
import type { ImportFacts, JobToSave } from "../domain/import-picture";
import type { FileSheet } from "../domain/import-values";

export interface NewJobRow {
  id: string;
  businessId: string;
  phone: PhoneE164;
  customerName?: string | undefined;
  address: string;
  jobTypeId: string;
  scheduledAt?: string | undefined;
  urgent: boolean;
  quotedPriceCents?: number | undefined;
  /** Tax on top of the price (B718): 825 is 8.25%. */
  taxBasisPoints?: number | undefined;
  leadSource?: LeadSource | undefined;
  notes?: string | undefined;
  customFields: CustomFields;
  allowOpenJob: boolean;
  /** Minutes; left out: the job type's length (B143). */
  durationMinutes?: number | undefined;
  /** Saved with the job in the same transaction; left out: no place. */
  place?: AddressPlace | undefined;
  /** Saved on the customer after the job (B124); left out: the saved one stays. */
  customerEmail?: string | undefined;
}

/** Why a new job was not saved. */
export type NewJobRefusal =
  | { outcome: "open_job_exists"; openJobIds: string[] }
  | { outcome: "id_taken" | "unknown_job_type" | "scheduled_in_past" };

export type CreateJobOutcome =
  | { outcome: "created" | "existing"; job: Job; customer: Customer | null }
  | NewJobRefusal;

export interface JobsRepo {
  /** The live job type's fields in the business, or null. Runs as the caller. */
  jobTypeFields(
    userId: string,
    businessId: string,
    jobTypeId: string,
  ): Promise<FieldDefinition[] | null>;
  /** Like jobTypeFields, plus the job's own type when archived (renamed since, B112). */
  jobTypeFieldsForEdit(
    userId: string,
    businessId: string,
    jobId: string,
    jobTypeId: string,
  ): Promise<FieldDefinition[] | null>;
  /** Creates the job and saves its customer in one transaction, or answers the saved job. */
  create(userId: string, job: NewJobRow): Promise<CreateJobOutcome>;
}

/** A job a tech adds for themself (B435): what createJob takes, less what is the owner's to set. */
export type OwnJobRow = Omit<NewJobRow, "leadSource" | "urgent" | "durationMinutes">;

/** On open_job_exists: only open jobs the caller holds. */
export type AddOwnJobOutcome = { outcome: "created" | "existing"; job: Job } | NewJobRefusal;
export type UndoOwnJobOutcome = "undone" | "too_late" | "not_found";

export interface OwnJobsRepo {
  /** Saves the job, its place, customer and the owner's notice in one transaction. Needs job.add_own. */
  add(userId: string, job: OwnJobRow): Promise<AddOwnJobOutcome>;
  /** Takes the caller's own add back, a few seconds after it. Needs job.add_own. */
  undo(userId: string, businessId: string, jobId: string): Promise<UndoOwnJobOutcome>;
}

export type MoveOutcome =
  | { outcome: "moved"; job: Job }
  | { outcome: "illegal" | "not_found" | "job_tech_changed" };

export type CancelOutcome =
  /** offersNotified: techs with an open offer told the job is gone (B219). */
  | { outcome: "canceled"; job: Job; techNotified: boolean; offersNotified: number }
  | { outcome: "illegal" | "not_found" };

export interface JobCancelRepo {
  /** Cancels a job not yet done with a reason, closes its offers, tells a tech who held it or had an open offer. Needs job.cancel. */
  cancel(userId: string, businessId: string, jobId: string, reason: string): Promise<CancelOutcome>;
}

/** The fields an edit changes; a key left out stays as it is, null clears it. */
export interface JobChanges {
  address?: string | undefined;
  jobTypeId?: string | undefined;
  customFields?: CustomFields | undefined;
  scheduledAt?: string | null | undefined;
  urgent?: boolean | undefined;
  quotedPriceCents?: number | null | undefined;
  /** Tax on top of the price (B718); null clears it. */
  taxBasisPoints?: number | null | undefined;
  leadSource?: LeadSource | null | undefined;
  notes?: string | null | undefined;
  /** Minutes. A new job type without it takes that type's length (B143). */
  durationMinutes?: number | undefined;
  /** Only with a new address: that address's place. A new address without it clears the place. */
  place?: AddressPlace | null | undefined;
}

export type EditOutcome =
  | { outcome: "edited"; job: Job; techNotified: boolean }
  | { outcome: "illegal" | "not_found" | "unknown_job_type" | "scheduled_in_past" }
  | { outcome: "tech_busy"; busyJobIds: string[] };

export interface JobEditRepo {
  /**
   * Saves the changes of a job not yet closed; tells its tech after accept. Needs job.create and
   * job.view_all. A taken job's new time over another of its tech's jobs is tech_busy unless
   * allowOverlap (B204).
   */
  edit(
    userId: string,
    businessId: string,
    jobId: string,
    changes: JobChanges,
    allowOverlap: boolean,
  ): Promise<EditOutcome>;
}

export type JobNowOutcome =
  | { outcome: "saved"; techNotified: boolean }
  | { outcome: "illegal" | "job_tech_changed" | "not_found" }
  | { outcome: "tech_busy"; busyJobIds: string[] };

export interface JobNowRepo {
  /**
   * A taken job's planned time becomes now (B764). For its own tech, or someone with job.create and
   * job.view_all. `techId`: the tech the person saw on it.
   */
  doNow(
    userId: string,
    job: { businessId: string; jobId: string; techId: string; allowOverlap: boolean },
  ): Promise<JobNowOutcome>;
}

export type WorkOutcome = { outcome: "found"; work: JobWork } | { outcome: "not_found" };

export interface JobWorkRepo {
  /** The caller's own active job with its job type and who to call. Needs job.update_status. */
  view(userId: string, businessId: string, jobId: string): Promise<WorkOutcome>;
}

export interface NextTimeNoteRepo {
  /** False: no such note, or not the caller's to remove (B866). */
  remove(userId: string, businessId: string, noteId: string): Promise<boolean>;
}

export interface JobSourceRepo {
  /** False: no such job, or not the caller's (B1050). Null clears it. */
  set(
    userId: string,
    job: { businessId: string; jobId: string; leadSource: LeadSource | null },
  ): Promise<boolean>;
}

export type ThanksRefusal = "not_found" | "not_thankable" | "already_thanked";

/** "Nice work" (B867). The owner's side of one job comes with `JobDetailRepo`. */
export interface ThanksRepo {
  /** Without a text: a plain "Nice work". */
  give(
    userId: string,
    thanks: { businessId: string; jobId: string; text?: string | undefined },
  ): Promise<"sent" | ThanksRefusal>;
  mine(userId: string): Promise<MyThanks[]>;
  /** False: no such thanks, or not theirs. */
  seen(userId: string, thanksId: string): Promise<boolean>;
}

export type CanceledJobOutcome =
  | { outcome: "found"; canceledJob: CanceledJob }
  | { outcome: "not_found" };

export interface CanceledJobRepo {
  /** The caller's own job someone else canceled. Needs job.update_status. */
  view(userId: string, businessId: string, jobId: string): Promise<CanceledJobOutcome>;
}

export type JobDetailOutcome = { outcome: "found"; job: JobDetail } | { outcome: "not_found" };

export interface JobDetailRepo {
  /** One job as the owner sees it. Needs job.view_all; the contact also customer.view. */
  view(userId: string, businessId: string, jobId: string): Promise<JobDetailOutcome>;
}

/** A done job's money as saved on jobs.jobs, with the parts total of each payer (B316). */
export interface SavedJobMoney {
  /** Before tax. */
  amountCents: number;
  taxBasisPoints: number | null;
  taxCents: number;
  totalCents: number;
  paymentMethod: PaymentMethod;
  paidTo: MoneyParty;
  techPercent: number;
  techName: string | null;
  businessName: string;
  techShareCents: number;
  businessShareCents: number;
  customerLines: CustomerLines | null;
  parts: PartLine[];
  partsByTechCents: number;
  partsByBusinessCents: number;
  /** B319: when the receipt email went out (ISO UTC); null when none was sent. */
  receiptSentAt: string | null;
}

export type JobMoneyOutcome =
  | { outcome: "found"; money: SavedJobMoney }
  | { outcome: "not_found" }
  | { outcome: "illegal" };

export interface JobHistoryRepo {
  /** A job's steps, newest first, or null. Needs job.view_all, checked live (null without it). */
  read(userId: string, businessId: string, jobId: string): Promise<JobHistoryEvent[] | null>;
}

export interface JobMoneyRepo {
  /** A done job's saved money. Needs job.view_all, checked live (not_found without it). */
  view(userId: string, businessId: string, jobId: string): Promise<JobMoneyOutcome>;
}

export interface BoardRepo {
  /** The owner's board for one business, by its time zone. Needs job.view_all. */
  read(userId: string, businessId: string): Promise<BoardRead>;
}

/** What splits an open job with this price. */
export type OpenMoney<Price extends number | null> = SplitView & {
  priceCents: Price;
  partsCents: number;
  taxBasisPoints: number | null;
};

/** The day's money (B897): what done jobs left for the business, and what splits each open job with a price. */
export interface DayMoney {
  doneCents: number;
  open: OpenMoney<number>[];
}

/** The board as saved. `leftToday` is null without both balance actions. */
export interface BoardRead extends Omit<Board, "totals"> {
  totals: Omit<
    Board["totals"],
    "leftCents" | "leftWithTaxCents" | "paidCents" | "paidBeforeTaxCents"
  >;
  leftToday: DayMoney | null;
  /** False without job.close: which jobs are paid is not known then. */
  seesPaid: boolean;
}

export interface CalendarRepo {
  /** Jobs and tech columns of `days` business days from `from`. Needs job.view_all. */
  read(
    userId: string,
    businessId: string,
    from: string,
    days: number,
    includeCanceled: boolean,
  ): Promise<Calendar>;
}

export interface FreeTechsRepo {
  /** Who is free for the job's time, free first; null = no such job. Needs job.assign. */
  read(userId: string, businessId: string, jobId: string): Promise<FreeTechs | null>;
}

export interface MyScheduleRepo {
  /** The caller's own taken jobs of `days` days from `from` (each business's today if left out). */
  read(userId: string, from: string | undefined, days: number): Promise<MySchedule>;
}

export interface JobStatusRepo {
  /** Moves a job in legal order (own job, or any with job.view_all); the database records the event. */
  move(
    userId: string,
    businessId: string,
    jobId: string,
    status: MovableStatus,
    point: StatusPoint | null,
    /** The tech the caller saw: another one now moves nothing (B577). Undefined: not checked. */
    seenTechId: string | undefined,
  ): Promise<MoveOutcome>;
}

/** What the split needs, read with the job locked: the tech and the percents (null = unset). */
export interface CloseView extends SplitView {
  techId: string;
}

export interface CloseMoney {
  amountCents: Cents;
  parts: PartLine[];
  /** Set by a close only: Mark paid keeps the close's (B1008). */
  serviceFeeCents?: number | null;
  paymentMethod: PaymentMethod;
  paidTo: MoneyParty;
  techPercent: number;
  techShareCents: Cents;
  businessShareCents: Cents;
  balanceChangeCents: Cents;
  taxBasisPoints: number | null;
  taxCents: Cents;
  techSharesTax: boolean;
}

/** A close the customer did not pay yet (B933): what was agreed, kept for Mark paid. */
export interface NotPaidClose {
  /** Null: no price yet. */
  amountCents: Cents | null;
  parts: PartLine[];
  serviceFeeCents: number | null;
  taxBasisPoints: number | null;
  techPercent: number;
  techSharesTax: boolean;
  techOwns: boolean;
}

export type CloseWrite =
  | { result: "not_paid"; agreed: NotPaidClose }
  | { result: "done"; money: CloseMoney }
  | { result: "customer_canceled"; cancelReason: string };

export interface CloseRequest {
  businessId: string;
  jobId: string;
  result: CloseResult | "not_paid";
  /** The Idempotency-Key and its request's hash. */
  key: string;
  requestHash: string;
  /** A done close only: saved on the job's customer in the same transaction (B124). */
  customerEmail?: string | undefined;
  /** The tech the caller saw on the job (B535); left out: not checked. */
  techId?: string | undefined;
  /** A done close only: for the next visit, saved in the same transaction (B866). */
  nextTimeNote?: string | undefined;
}

export interface CloseAnswer {
  job: Job;
  close: JobClose;
}

/** A `repeat` wrote nothing: its answer is the closed job as it is now (B407). */
export type CloseOutcome =
  | { outcome: "closed" | "repeat"; answer: CloseAnswer }
  | { outcome: "not_found" | "illegal" | "job_tech_changed" | "invoice_paid" | "reused" };

export interface JobCloseRepo {
  /**
   * In one transaction: claims the key, locks the job and reads it, and refuses when `techId` is
   * not the job's tech now. Then asks `decide` for the money, closes the job and writes the tech's
   * ledger move. A refusal keeps nothing.
   */
  close(
    userId: string,
    request: CloseRequest,
    decide: (view: CloseView) => CloseWrite,
  ): Promise<CloseOutcome>;
}

/** What Mark paid splits, read with the job locked: the rules and the parts of the close. */
export interface MarkPaidView {
  techPercent: number;
  techSharesTax: boolean;
  techOwns: boolean;
  taxBasisPoints: number | null;
  parts: PartLine[];
}

export interface JobMarkPaidRepo {
  /**
   * In one transaction: claims the key, locks the job, asks `decide` for the money, saves it with
   * the tech's ledger move, and marks the job's sent invoice paid. A refusal keeps nothing.
   */
  markPaid(
    userId: string,
    request: { businessId: string; jobId: string; key: string; requestHash: string },
    decide: (view: MarkPaidView) => CloseMoney | CorrectRefusal,
  ): Promise<
    | { outcome: "closed" | "repeat"; answer: CloseAnswer }
    | { outcome: "not_found" | "illegal" | "reused" | "parts_above_amount_not_confirmed" }
  >;
}

/** What a correction splits again, read with the job locked: the saved percent, payer, parts, tax. */
export interface CorrectView {
  techPercent: number;
  paidTo: MoneyParty;
  parts: { costCents: Cents; paidBy: MoneyParty }[];
  taxBasisPoints: number | null;
  /** The business's choice when the job closed (B718), not the one now. */
  techSharesTax: boolean;
}

export interface CorrectMoney {
  amountCents: Cents;
  taxBasisPoints: number | null;
  taxCents: Cents;
  /** The new percent; undefined keeps the saved one (B260). */
  techPercent?: number | undefined;
  techShareCents: Cents;
  businessShareCents: Cents;
  balanceChangeCents: Cents;
}

export interface CorrectRequest {
  businessId: string;
  jobId: string;
  /** Why the owner corrected the amount, trimmed (B259). Kept on the correction entry. */
  reason: string;
  key: string;
  requestHash: string;
}

export interface CorrectAnswer extends CloseAnswer {
  correctionCents: Cents;
}

/** `decide` refuses a correction instead of answering money (B78). */
export interface CorrectRefusal {
  refused: "parts_above_amount_not_confirmed";
}

export type CorrectOutcome =
  | { outcome: "corrected" | "repeat"; answer: CorrectAnswer }
  | { outcome: "not_found" | "illegal" | "reused" | "parts_above_amount_not_confirmed" };

export interface JobCorrectRepo {
  /**
   * In one transaction: claims the key, locks the done job and reads it, asks `decide` for the
   * new split, then saves it and writes a correction entry for the difference. A refusal from
   * `decide` rolls it all back, the key claim too.
   */
  correct(
    userId: string,
    request: CorrectRequest,
    decide: (view: CorrectView) => CorrectMoney | CorrectRefusal,
  ): Promise<CorrectOutcome>;
}

/** A done job's saved money and what a correction splits again, read with no lock (B240). */
export interface CorrectionPeek extends CorrectView {
  amountCents: Cents;
  taxCents: Cents;
  techShareCents: Cents;
  businessShareCents: Cents;
}

export type CorrectionPeekOutcome =
  | { outcome: "ready"; peek: CorrectionPeek }
  | { outcome: "not_found" | "illegal" };

export interface CorrectionPreviewRepo {
  /** Needs job.change_amount_after_close; the database refuses (42501) without it. */
  peek(userId: string, businessId: string, jobId: string): Promise<CorrectionPeekOutcome>;
}

/** An open job's saved tech share and what the preview splits, read with no lock (B187). */
export interface JobPercentPeek extends SplitView {
  /** The job's own tax rate (B718); null: nobody set one. */
  jobTaxBasisPoints: number | null;
  techName: string | null;
  quotedPriceCents: number | null;
  partsCents: number;
}

export type JobPercentPeekOutcome =
  | { outcome: "ready"; peek: JobPercentPeek }
  | { outcome: "not_found" | "illegal" };

export interface JobPercentPreviewRepo {
  /** Needs team.manage; the database refuses (42501) without it. */
  peek(userId: string, businessId: string, jobId: string): Promise<JobPercentPeekOutcome>;
}

/** Reads a business's job types (B12). Not a member: the database refuses (42501). */
export interface JobTypesReader {
  list(userId: string, businessId: string): Promise<JobType[]>;
}

/** A new job type (B112); prices in cents, null: no price. */
export interface NewJobType {
  businessId: string;
  name: string;
  icon: string;
  durationMinutes: number;
  priceMinCents: number | null;
  priceMaxCents: number | null;
  fields: FieldDefinition[];
}

/** The fields an edit changes; a key left out stays as it is, null clears a price. */
export interface JobTypeChanges {
  name?: string | undefined;
  priceMinCents?: number | null | undefined;
  priceMaxCents?: number | null | undefined;
  /** The whole list, in order. */
  fields?: FieldDefinition[] | undefined;
}

export type AddJobTypeOutcome =
  | { outcome: "added"; jobType: JobType }
  | { outcome: "reused" | "name_taken" | "full" };

export type EditJobTypeOutcome =
  | { outcome: "edited"; jobType: JobType }
  | { outcome: "not_found" | "name_taken" | "price_range_invalid" };

export type ArchiveJobTypeOutcome =
  | { outcome: "archived"; archivedAt: string }
  | { outcome: "not_found" };

export interface JobTypesWriter {
  /** Adds a job type once per Idempotency-Key (a retry answers the first type). Needs business.manage. */
  add(
    userId: string,
    jobType: NewJobType,
    once: { key: string; requestHash: string },
  ): Promise<AddJobTypeOutcome>;
  /** Renames or reprices; a type jobs use comes back as a new version (new id). */
  edit(
    userId: string,
    businessId: string,
    jobTypeId: string,
    changes: JobTypeChanges,
  ): Promise<EditJobTypeOutcome>;
  archive(userId: string, businessId: string, jobTypeId: string): Promise<ArchiveJobTypeOutcome>;
}

/** jobs.set_job_type_percent's answer (B298). */
export type SetJobTypePercentOutcome =
  | { outcome: "changed"; percent: JobTypePercent }
  | { outcome: "not_found" | "invalid_percent" };

/** The tech percent per job type (B298). Needs team.manage; the database refuses (42501) without it. */
export interface JobTypePercents {
  /** Live job types in listJobTypes order; techPercent null where none is set. */
  percents(userId: string, businessId: string): Promise<JobTypePercent[]>;
  /** Sets or clears (null) a live type's percent in place; the same value writes nothing. */
  setPercent(
    userId: string,
    businessId: string,
    jobTypeId: string,
    percent: number | null,
  ): Promise<SetJobTypePercentOutcome>;
}

/** The job filters, as the database takes them (spec 2026-12-14-2130-search-filters). */
export interface JobFilterValues {
  term: string | null;
  statuses: string[] | null;
  techIds: string[] | null;
  jobTypeIds: string[] | null;
  customerId: string | null;
  paymentMethods: string[] | null;
  minAmountCents: number | null;
  maxAmountCents: number | null;
  from: string | null;
  to: string | null;
  /** B266 drill-down: weekday (0 Sunday) and hour of the job start in the business time zone. */
  leadSources: string[] | null;
  weekdays: number[] | null;
  hours: number[] | null;
  /** Done jobs closed in [doneFrom, doneTo). */
  doneFrom: string | null;
  doneTo: string | null;
  /** Canceled jobs, by the kind of the reason, closed in [canceledFrom, canceledTo). */
  cancelKinds: string[] | null;
  canceledFrom: string | null;
  canceledTo: string | null;
  /** Only jobs with an unpaid invoice; null for every job. */
  unpaid: true | null;
}

export interface JobSearchRequest extends JobFilterValues {
  businessId: string | null;
  /** The last job shown, by (start, id); null for the first page. */
  after: { at: string; id: string } | null;
  rows: number;
}

/** `isCopy`: another business sent it (B661). For the export only: the answer to the apps leaves it out. */
export type FoundJob = JobSearchRow & { isCopy?: true };
export type FoundJobsPage = Omit<JobSearchPage, "items"> & { items: FoundJob[] };

export interface JobSearchRows {
  /** Each item with its start as the database wrote it, for the cursor. */
  items: { at: string; item: FoundJob }[];
  totals: JobSearchPage["totals"];
}

export interface JobSearchRepo {
  /** Jobs the caller sees in their businesses (or one), newest start first, and totals. */
  search(userId: string, request: JobSearchRequest): Promise<JobSearchRows>;
}

/** Where a row stands in the Jobs table (jobs.jobs_table; spec 2026-12-22-1800-jobs-table-api). */
export interface JobsTablePlace {
  /** Which part of the table, 0 to 5: late, no tech, not closed and unpaid, today, ahead, earlier. */
  place: number;
  /** Earlier days; 1 for unpaid, which so comes after not closed; else 0. */
  daysAgo: number;
  /** The start as the database wrote it, so microseconds survive. */
  start: string;
  id: string;
}

export interface JobsTableRequest extends JobFilterValues {
  businessId: string;
  /** Only the job with this number, exactly (B745); null: any. */
  number: number | null;
  needsYou: boolean;
  /** The app knows unpaid: its reason, its order and its money. */
  withUnpaid: boolean;
  /** Only jobs whose estimate waits, of this many last sent ones; null: no such filter (B594). */
  waitingOfLast: number | null;
  /** The last row shown and the moment of page one; null for the first page. */
  after: (JobsTablePlace & { moment: string }) | null;
  rows: number;
}

export interface JobsTableRows extends Omit<JobsTablePage, "items" | "nextCursor"> {
  items: { at: JobsTablePlace; item: JobsTableRow }[];
  /** When page one was read: late and needs you are as of then. */
  moment: string;
}

export interface JobsTableRepo {
  /** One business's jobs in table order, with groups and totals. Needs job.view_all, else 42501. */
  read(userId: string, request: JobsTableRequest): Promise<JobsTableRows>;
}

/** Why an address lookup failed; the vendor's words never leave the adapter (ADR 0019). */
export type AddressLookupFailure = "not_allowed" | "unavailable" | "not_in_plan" | "search_off";

export type AddressLookup<T> = { ok: true; value: T } | { ok: false; error: AddressLookupFailure };

export type Point = Pick<AddressPlace, "lat" | "lng">;

/** Where a business works (B626): the middle of its picked addresses, else a text to look up. */
export interface UsualAreas {
  /** Needs job.create or job.add_own, else 42501. */
  of(userId: string, businessId: string): Promise<{ point: Point | null; text: string | null }>;
}

/** Who asks, and the business whose plan counts the search (B678). */
export interface AddressSearchBy {
  userId: string;
  businessId: string;
}

/** Address search for a new job (spec 2026-12-15-0156-address-autocomplete), the maps port as jobs uses it. */
export interface AddressFinder {
  /** With `near`, the closest come first. It is asked only for a search that was counted. */
  suggest(
    by: AddressSearchBy,
    input: {
      text: string;
      sessionToken: string;
      near?: (() => Promise<Point | null>) | undefined;
    },
  ): Promise<AddressLookup<AddressSuggestion[]>>;
  /** value null: the place is unknown. */
  resolve(
    by: AddressSearchBy,
    input: { placeId: string; sessionToken: string; language?: "en" | "he" | undefined },
  ): Promise<AddressLookup<ResolvedAddress | null>>;
}

/**
 * The caller's live right to make jobs, job.create or job.add_own (B29: the token may be an hour
 * old). No right: 42501.
 */
export interface JobCreateCheck {
  check(userId: string, businessId: string): Promise<void>;
}

/** Who holds a job id (B226): no job, a live job of this business, or any other job. */
export type JobIdState = "free" | "here" | "taken";

/** Asked before a paid place lookup, so a lookup that would save nothing is never paid (B226). */
export interface JobIdCheck {
  /** Needs job.create or job.add_own, else 42501. */
  state(userId: string, businessId: string, jobId: string): Promise<JobIdState>;
}

/** The caller's resolved picks, kept 24 hours so a job saves its place without a second paid call (B226). */
export interface PickedPlaces {
  /** A second resolve of the same place replaces it. Needs job.create or job.add_own. */
  remember(userId: string, businessId: string, placeId: string, place: AddressPlace): Promise<void>;
  /** The caller's own pick of that place inside 24 hours, else null. Needs job.create or job.add_own. */
  find(userId: string, businessId: string, placeId: string): Promise<AddressPlace | null>;
}

/** jobs.set_job_percent's answer (B65). */
export type JobPercentOutcome =
  | { outcome: "changed"; percent: JobPercent }
  | { outcome: "not_found" | "illegal" | "invalid_percent" };

export interface JobPercentRepo {
  /** Sets (or clears with null) the owner's split percent on one open job. Needs team.manage. */
  set(
    userId: string,
    businessId: string,
    jobId: string,
    jobPercent: number | null,
  ): Promise<JobPercentOutcome>;
}

/** jobs.list_saved_filters and jobs.save_filters answers (B153). */
export type SavedFiltersList =
  | { outcome: "ok"; savedFilters: SavedFilter[] }
  | { outcome: "not_found" };
export type SaveFiltersOutcome =
  | { outcome: "ok"; savedFilter: SavedFilter }
  | { outcome: "not_found" | "too_many" };

export interface SavedFiltersRepo {
  /** The caller's own live sets in one business, last changed first. */
  list(userId: string, businessId: string): Promise<SavedFiltersList>;
  /** Saves under a name; the caller's set with the same name (any case) is replaced. */
  save(
    userId: string,
    businessId: string,
    name: string,
    filters: SavedJobFilters,
  ): Promise<SaveFiltersOutcome>;
}

/** What an estimate write sends to the database: only the keys the person sent. */
export interface EstimateChanges {
  lines?: EstimateLineInput[] | undefined;
  taxBasisPoints?: number | undefined;
  validDays?: number | undefined;
  /** Empty clears it. */
  note?: string | undefined;
}

/** The estimate an edit or a send is for. */
export interface SeenEstimate {
  businessId: string;
  estimateId: string;
  /** Its updatedAt as the person saw it; left out, a change by someone else is not noticed. */
  updatedAt?: string | undefined;
}

/** An estimate write's answer, or why the database refused it. */
export type EstimateOutcome<Refusal extends string> =
  | { outcome: "done"; estimate: Estimate }
  | { outcome: Refusal | "not_found" | "job_closed" };

/** Idempotent writes also answer a repeat (the estimate as it is now) or a reused key. */
export type OnceEstimateOutcome<Refusal extends string> = EstimateOutcome<
  Refusal | "idempotency_key_reused"
>;

export type CreateEstimateRefusal = "estimate_exists" | "total_too_large";
export type EditEstimateRefusal =
  | "estimate_frozen"
  | "estimate_approved"
  | "estimate_changed"
  | "total_too_large";
export type SendEstimateRefusal =
  | "estimate_frozen"
  | "estimate_approved"
  | "no_lines"
  | "estimate_changed"
  | "no_customer_email"
  | "no_business_address";
export type ResendEstimateRefusal =
  | "estimate_draft"
  | "estimate_replaced"
  | "already_decided"
  | "estimate_expired"
  | "no_customer_email"
  | "no_business_address";
export type ReviseEstimateRefusal = "estimate_draft" | "estimate_approved" | "not_newest";

export type DecideByHandRefusal =
  | "already_decided"
  | "estimate_replaced"
  | "no_lines"
  | "total_changed"
  | "estimate_changed";

/** A decision marked by hand: what the customer said, how, and the estimate they answered to. */
export interface HandDecision {
  decision: EstimateDecision;
  how: HandDecisionWay;
  totalCents: number;
  /** The estimate's updatedAt as the person saw it; left out, only the total is checked. */
  updatedAt?: string | undefined;
}

/** What the approve page's decision did (B333). The same decision again answers the same. */
export type DecideEstimateOutcome =
  | { outcome: "decided"; estimateId: string; decision: EstimateDecision; decidedAt: string }
  | {
      outcome:
        | "already_decided"
        | "not_sent"
        | "replaced"
        | "expired"
        | "job_closed"
        | "email_changed"
        | "not_found";
    };

export interface OnceRequest {
  key: string;
  requestHash: string;
}

/** Estimates (B332). Every call but `decide` runs as the caller; the database checks job.close
 * and the own-job rule live. */
export interface EstimatesRepo {
  create(
    userId: string,
    request: { businessId: string; jobId: string; changes: EstimateChanges } & OnceRequest,
  ): Promise<OnceEstimateOutcome<CreateEstimateRefusal>>;
  forJob(userId: string, businessId: string, jobId: string): Promise<Estimate | null>;
  byId(userId: string, businessId: string, estimateId: string): Promise<Estimate | null>;
  edit(
    userId: string,
    request: SeenEstimate & { changes: EstimateChanges },
  ): Promise<EstimateOutcome<EditEstimateRefusal>>;
  /** Emails the customer, so it throws 429 over the limits of platform/document-email-limits.ts:
   * nothing is sent then. A repeat of a key counts nothing. */
  send(
    userId: string,
    request: SeenEstimate & OnceRequest,
  ): Promise<OnceEstimateOutcome<SendEstimateRefusal>>;
  /** Emails it again when a mark is there, else nothing goes out (B532). Counts and throws as send. */
  resend(
    userId: string,
    request: { businessId: string; estimateId: string } & OnceRequest,
  ): Promise<OnceEstimateOutcome<ResendEstimateRefusal>>;
  revise(
    userId: string,
    request: { businessId: string; estimateId: string } & OnceRequest,
  ): Promise<OnceEstimateOutcome<ReviseEstimateRefusal>>;
  /** The caller tells what the customer said (B385); the database also checks job.view_all. */
  decideByHand(
    userId: string,
    request: { businessId: string; estimateId: string } & HandDecision & OnceRequest,
  ): Promise<OnceEstimateOutcome<DecideByHandRefusal>>;
  /**
   * With no caller: the approve page, after the API checked the link token (B333). inbox: the hash
   * of the address the link was mailed to (B533), null for a link with none. Never log it.
   */
  decide(
    businessId: string,
    estimateId: string,
    decision: EstimateDecision,
    inbox: string | null,
  ): Promise<DecideEstimateOutcome>;
}

/** Reads an .xlsx or CSV file of a stranger (integrations/spreadsheet). */
export interface FileReader {
  read(
    bytes: Uint8Array,
    limits: { rows: number },
  ): Promise<{ ok: true; sheets: FileSheet[] } | { ok: false; problem: ImportFileProblem }>;
}

/** What a file is compared with. `version` changes with every import and undo. */
export type VersionedImportFacts = ImportFacts & { version: number };

export interface JobImportsRepo {
  /** No import.run, live: 42501. */
  facts(
    userId: string,
    ask: { businessId: string; phones: string[]; firstDay: string | null; lastDay: string | null },
  ): Promise<VersionedImportFacts>;
  /**
   * All the jobs or none. saved: also when this id was saved before. changed: another import or an
   * undo came in since the facts were read. No import.run, live: 42501.
   */
  save(
    userId: string,
    file: {
      id: string;
      businessId: string;
      fileName: string;
      leftOutRows: number;
      version: number;
      jobs: JobToSave[];
    },
  ): Promise<{ outcome: "saved"; import: JobImport } | { outcome: "id_taken" | "changed" }>;
  list(userId: string, businessId: string): Promise<JobImport[]>;
  undo(
    userId: string,
    businessId: string,
    importId: string,
  ): Promise<{ outcome: "undone"; jobs: number; customers: number } | { outcome: "not_found" }>;
}

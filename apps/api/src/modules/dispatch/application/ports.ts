// What the dispatch use cases need from the outside. Adapters implement these.
import type {
  activeJobStatuses,
  Cents,
  CustomFieldList,
  Job,
  JobAsk,
  JobContact,
  JobLink,
  MoneyParty,
  MovableStatus,
  OfferFilter,
  OfferState,
  OfferView,
  OpenLink,
  PassedJobPreview,
  PaymentMethod,
  Result,
  SkippedTech,
  TechFreeAt,
} from "@jovi/shared";
import type { CloseMoney, CloseView, OpenMoney } from "../../jobs";
import type { LinkFacts } from "./link-message";

export interface Offer {
  techId: string;
  sentAt: string;
  state: OfferState;
}

export type SendOutcome =
  | {
      outcome: "sent";
      job: Job;
      /** Every offer of the job, from earlier sends too. */
      offers: Offer[];
      /** Techs of this send who hold an open offer now. */
      askedTechIds: string[];
      skipped: SkippedTech[];
    }
  | { outcome: "bad_techs" | "unavailable"; techIds: string[] }
  | { outcome: "not_found" | "not_open" | "no_techs" | "idempotency_key_reused" };

/** The caller's Idempotency-Key and the hash of the request it came with (B698). */
export interface SendOnce {
  key: string;
  requestHash: string;
}

export type AssignOutcome =
  | { outcome: "assigned"; job: Job; techNotified: boolean }
  | { outcome: "tech_busy"; busyJobIds: string[] }
  | { outcome: "not_found" | "not_open" | "bad_tech" };

/** An offer as saved. `money` is null once it is answered. */
export interface OfferRead
  extends Omit<OfferView, "priceCents" | "keepPercent" | "keepCents" | "usualKeep"> {
  money: OfferMoney | null;
}

/** What splits the job for this tech (B898). `usual`: with no price, what this job type usually costs. */
export type OfferMoney = OpenMoney<number | null> & {
  usual: { fromCents: number; toCents: number } | null;
};

export type ViewOutcome = { outcome: "found"; offer: OfferRead } | { outcome: "not_found" };

export type UndoOutcome =
  | { outcome: "undone"; offer: OfferRead }
  | { outcome: "too_late" | "not_found" };

/** The job's point while the caller's own offer is open; null when the job has no place. */
export type PointOutcome =
  | { outcome: "found"; point: { lat: number; lng: number } | null }
  | { outcome: "not_found" }
  // B209: the offer used its 10 measures (counted in the database for the offer's life).
  | { outcome: "rate_limited" };

export type AcceptOutcome =
  | { outcome: "accepted"; job: Job; customer: JobContact }
  | { outcome: "taken" | "not_found" };

export type DeclineOutcome = { outcome: "declined" | "answered" | "not_found" };

/** Every call runs as the caller; the database checks their action in the job's business. */
export interface OffersRepo {
  /**
   * techIds null = everyone in the business who can accept, except the caller. only null = one
   * listed tech who can't get an offer refuses the send; else they are skipped (B501). once null =
   * an app that sends no key: every call is a new send.
   */
  send(
    userId: string,
    businessId: string,
    jobId: string,
    techIds: string[] | null,
    only: OfferFilter | null,
    once: SendOnce | null,
  ): Promise<SendOutcome>;
  /** allowOverlap false = refuse when the tech holds another job at that time. */
  assign(
    userId: string,
    businessId: string,
    jobId: string,
    techId: string,
    allowOverlap: boolean,
  ): Promise<AssignOutcome>;
  view(userId: string, businessId: string, jobId: string): Promise<ViewOutcome>;
  /** The caller's open offers in every business where they may accept jobs, newest sent first. */
  listOpen(userId: string): Promise<OfferRead[]>;
  /** Only for the API to work out miles; never sent to the phone. */
  point(userId: string, businessId: string, jobId: string): Promise<PointOutcome>;
  accept(userId: string, businessId: string, jobId: string): Promise<AcceptOutcome>;
  undoAccept(userId: string, businessId: string, jobId: string): Promise<UndoOutcome>;
  decline(userId: string, businessId: string, jobId: string): Promise<DeclineOutcome>;
}

/** A tech's switch for new offers in one business (B75); null when not in the business. */
export interface AvailabilityRepo {
  get(userId: string, businessId: string): Promise<boolean | null>;
  set(userId: string, businessId: string, available: boolean): Promise<boolean | null>;
}

/** Techs who turned new offers off in one business (B149); null when the caller is not in it. */
export interface UnavailableRepo {
  list(userId: string, businessId: string): Promise<string[] | null>;
}

/** The time a job would take, before it exists. */
export interface TimeAsked {
  businessId: string;
  start: string;
  minutes: number;
}

/** Everyone else who can take jobs, by tech id (B499). */
export interface FreeAtRepo {
  list(userId: string, asked: TimeAsked): Promise<TechFreeAt[]>;
}

/** What one hand-back did: done now, a repeat of a done one, or refused. */
export type HandBackOutcome = "handed_back" | "repeat" | "reused" | "not_found" | "illegal";

/** B115. Runs as the caller, once per Idempotency-Key. */
export interface HandBackRepo {
  handBack(
    userId: string,
    request: {
      businessId: string;
      jobId: string;
      reason: string;
      key: string;
      requestHash: string;
    },
  ): Promise<HandBackOutcome>;
}

/** What one take-back did (B109, B234): moved, already where asked, or refused. */
export type TakeBackOutcome =
  | {
      outcome: "taken_back" | "unchanged";
      job: Job;
      /** The old tech was told. */
      techNotified: boolean;
      /** The person who got the job was told. */
      newTechNotified: boolean;
    }
  | { outcome: "tech_busy"; busyJobIds: string[] }
  | { outcome: "not_found" | "illegal" | "bad_tech" };

/** B109. Runs as the caller; techId null puts the job under Unassigned. */
export interface TakeBackRepo {
  takeBack(
    userId: string,
    request: { businessId: string; jobId: string; techId: string | null; allowOverlap: boolean },
  ): Promise<TakeBackOutcome>;
}

/** What one pull-back did (B233): pulled back to Unassigned, already there, or refused. */
export type PullBackOutcome =
  | { outcome: "pulled_back" | "unchanged"; job: Job; techNotified: boolean }
  | { outcome: "not_found" | "illegal" };

/** B233, Undo on "Job sent". Runs as the caller. */
export interface PullBackRepo {
  pullBack(
    userId: string,
    request: { businessId: string; jobId: string },
  ): Promise<PullBackOutcome>;
}

export const linkRefusals = [
  "not_found",
  "job_not_open",
  "already_member",
  "link_ended",
  "job_closed",
  "link_not_theirs",
  "already_taken",
] as const;
export type LinkRefusal = (typeof linkRefusals)[number] | "idempotency_key_reused";

export interface LinkOnce {
  key: string;
  requestHash: string;
}

/** A saved person, or a name and a phone: the contract lets through only one of the two. */
export interface SendLinkTo {
  businessId: string;
  jobId: string;
  techId?: string | undefined;
  name?: string | undefined;
  phone?: string | undefined;
  techPercent: number;
}

export interface LinkRef {
  businessId: string;
  jobId: string;
  linkId: string;
}

/** A link that was just made, and what its message says of the job. */
export interface MadeLink {
  link: JobLink;
  facts: LinkFacts;
}

/** Every call runs as the caller; the database checks their rights live. */
export interface JobLinksRepo {
  /** Counts to the day's limit in the same transaction. A repeat of the key doesn't count. */
  send(
    userId: string,
    to: SendLinkTo & { tokenHash: string },
    once: LinkOnce,
  ): Promise<Result<MadeLink, LinkRefusal>>;
  renew(
    userId: string,
    link: LinkRef & { tokenHash: string },
    once: LinkOnce,
  ): Promise<Result<MadeLink, LinkRefusal>>;
  list(
    userId: string,
    job: { businessId: string; jobId: string },
  ): Promise<Result<JobLink[], LinkRefusal>>;
  stop(userId: string, link: LinkRef): Promise<Result<JobLink, LinkRefusal>>;
}

export const openLinkRefusals = [
  "not_found",
  "job_not_open",
  "open_link_exists",
  "link_ended",
] as const;
export type OpenLinkRefusal = (typeof openLinkRefusals)[number] | "idempotency_key_reused";

export interface JobRef {
  businessId: string;
  jobId: string;
}

export interface MadeOpen {
  link: OpenLink;
  facts: LinkFacts;
}

/** A link for anyone (B663). Every call runs as the caller; the database checks their rights live. */
export interface OpenLinksRepo {
  /** Counts to the same day's limit as a personal link. */
  make(
    userId: string,
    to: JobRef & { techPercent: number; tokenHash: string },
    once: LinkOnce,
  ): Promise<Result<MadeOpen, OpenLinkRefusal>>;
  stop(userId: string, job: JobRef): Promise<Result<StoppedOpenLink, OpenLinkRefusal>>;
  asks(
    userId: string,
    job: JobRef,
  ): Promise<Result<{ openLink: OpenLink | null; asks: JobAsk[] }, OpenLinkRefusal>>;
  remove(userId: string, ask: JobRef & { askId: string }): Promise<Result<null, OpenLinkRefusal>>;
}
/** Without the share: who only assigns jobs may not read it. */
export type StoppedOpenLink = Omit<OpenLink, "techPercent">;

/**
 * What a job's link shows now (B654). The database decides it, in dispatch.link_view and
 * dispatch.open_link_view.
 */
export const linkPageStates = [
  "waiting",
  /** Taken, and a new link that no browser is tied to yet. */
  "new_browser",
  /** Taken, and this is the browser. */
  "taken",
  /** Was `taken` or `done`; they put the job in a business in the app (B661). */
  "in_business",
  "done",
  "other_browser",
  "said_no",
  "ran_out",
  "stopped",
  "wrong_digits",
  "someone_else",
  "taken_back",
  "given_back",
  "canceled",
  "replaced",
  /** The four of a link for anyone (B663): the form, */
  "open",
  /** this browser is on the list, */
  "asked",
  /** it was and said no, */
  "withdrawn",
  /** 20 people asked. */
  "full",
  /** The business is closed or the job is gone. */
  "ended",
  "not_found",
] as const;
export type LinkPageState = (typeof linkPageStates)[number];

/** The rest of the job, only in the browser that has it, until it is closed. Never the email. */
export interface HeldJob {
  status: (typeof activeJobStatuses)[number];
  customer: JobContact;
  address: string;
  notes: string | null;
  /** Only the filled ones, in the job type's order. */
  fields: CustomFieldList;
  quotedPriceCents: Cents | null;
  /** The job's own rate. */
  taxBasisPoints: number | null;
  /** The job's own rate, else the business's saved one: what a close starts with. */
  startTaxBasisPoints: number | null;
  /** The owner changed the share after Accept. */
  shareChanged: boolean;
}

/** What is left to read of a closed job, for the person who did it. Never a text somebody typed. */
export interface ClosedMoney {
  closedAt: string;
  /** Before tax. */
  amountCents: Cents;
  taxBasisPoints: number | null;
  taxCents: Cents;
  paymentMethod: PaymentMethod;
  paidTo: MoneyParty;
  techPartsCents: Cents;
  techPercent: number;
  techShareCents: Cents;
  /** With every correction. Negative: the tech owes the business. */
  balanceChangeCents: Cents;
  /** The tech's own; null once removed. */
  name: string | null;
  timeZone: string;
}

export interface LinkPageView {
  state: LinkPageState;
  /** Null when no name may show. */
  business: { id: string; name: string; phone: string | null; logoId: string | null } | null;
  /** Only while waiting, in the browser that has the job, or on a link for anyone that works. */
  /** `saidMinutes`: a length somebody set; null for the usual one (B1024). */
  facts:
    | (LinkFacts & { saidMinutes: number | null; techPercent: number; name: string | null })
    | null;
  /** Null in every state but `taken`. */
  job: HeldJob | null;
  /** Only in the state `done`; null there for a job closed with no split. */
  money: ClosedMoney | null;
  /** The business the job is in, only in the state `in_business`; null once that one is closed. */
  inBusiness: string | null;
  wasTaken: boolean;
  /** Only right after wrong digits. */
  triesLeft: number | null;
}

/** Runs with no caller: the token and the cookie are the proof, and only their hashes come here. */
export interface JobLinkPageRepo {
  show(tokenHash: string, cookieHash: string | null): Promise<LinkPageView>;
  accept(tokenHash: string, cookieHash: string, digits: string): Promise<LinkPageView>;
  decline(tokenHash: string): Promise<LinkPageView>;
  /** Never says anything about the number (B663). */
  ask(
    tokenHash: string,
    cookieHash: string,
    who: { name: string; phone: string },
  ): Promise<LinkPageView>;
  withdraw(tokenHash: string, cookieHash: string): Promise<LinkPageView>;
  move(tokenHash: string, cookieHash: string | null, status: MovableStatus): Promise<LinkPageView>;
  giveBack(tokenHash: string, cookieHash: string | null, reason: string): Promise<LinkPageView>;
  /**
   * Closes the job as done with the money `decide` answers; null saves nothing. The job stays locked
   * from what `decide` sees to the save. Not asked when the job can't be closed: the view says why.
   */
  close(
    tokenHash: string,
    cookieHash: string | null,
    decide: (job: HeldJob, view: CloseView) => CloseMoney | null,
  ): Promise<LinkPageView>;
}

/** Why a code opens nothing now (B661). One answer for unknown, used, old and gone. */
export const passCodeRefusals = ["code_ended", "job_started"] as const;
export type PassCodeRefusal = (typeof passCodeRefusals)[number];
/** Why a job was not put in a business. */
export const takePassRefusals = [
  ...passCodeRefusals,
  "not_found",
  "own_business",
  "linked_elsewhere",
  "already_linked",
] as const;
export type TakePassRefusal = (typeof takePassRefusals)[number] | "idempotency_key_reused";

/** The business's own copy of a job another business sent. */
export interface TakenPass {
  id: string;
  number: number;
  businessId: string;
}

/** Only the hash of a code comes here. */
export interface PassedJobsRepo {
  look(userId: string, codeHash: string): Promise<Result<PassedJobPreview, PassCodeRefusal>>;
  take(
    userId: string,
    to: { businessId: string; codeHash: string },
    once: LinkOnce,
  ): Promise<Result<TakenPass, TakePassRefusal>>;
}

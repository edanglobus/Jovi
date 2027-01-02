// What the messaging use cases need from the outside. Adapters implement these.
import type {
  Cents,
  EstimateDecision,
  JobChange,
  ListedNotification,
  Notification,
  NotificationCategory,
  PaymentMethod,
  QuietHours,
  Receipt,
  Result,
} from "@jovi/shared";

/** A center row with its owner and the raw database time (for the cursor). */
export interface SavedNotification {
  userId: string;
  notification: Notification;
  at: string;
  /** false: inside the person's quiet hours and not urgent (B75). The row stays; no push. */
  push: boolean;
}

/** What an offer push may say before accept: type, city or ZIP, urgency (B208). */
export interface OfferWords {
  jobType: string;
  area: string | null;
  urgent: boolean;
}

export interface NotifiedOffers {
  notifications: SavedNotification[];
  words: OfferWords | null;
}

/** A center row as the list shows it: with its business name and job title (B141). */
export interface ListedRow {
  id: string;
  at: string;
  /** null: a kind this API does not know, written for a newer version (B527). */
  notification: ListedNotification | null;
}

export interface SavedSetting {
  /** May be a kind this API does not know (B527): it has no switch for it. */
  category: string;
  enabled: boolean;
}

export type PageOutcome = { outcome: "ok"; notifications: ListedRow[] } | { outcome: "not_found" };

/** The caller's quiet hours (null = none); not_found when they are not in the business. */
export type QuietHoursOutcome =
  | { outcome: "ok"; quietHours: QuietHours | null }
  | { outcome: "not_found" };

export type SetOutcome = { outcome: "ok"; enabled: boolean } | { outcome: "locked" | "not_found" };

/** What a saved notice may say about its job on a locked phone (B886). */
export interface JobFacts {
  jobType: string;
  area: string | null;
  /** UTC; null: right away. */
  scheduledAt: string | null;
  urgent: boolean;
  /** Whom it is about; null for a reader who may not see every job. */
  techFirstName: string | null;
  /** The business's. */
  timeZone: string;
}

/** What a push of a saved notice may say. job is null for a reader who may not see it now. */
export interface NoticeFacts {
  job: JobFacts | null;
  /** On job_changed: what happened to it for the reader (B993). */
  change: JobChange | null;
}

/** Every call runs as the caller; the database keeps each person to their own rows. */
export interface NotificationsRepo {
  /**
   * New job_offer rows for the job's open offers (empty when all were notified already), and the
   * offer's push words (null when the job is gone).
   */
  notifyOffers(userId: string, businessId: string, jobId: string): Promise<NotifiedOffers>;
  jobFacts(userId: string, notificationId: string): Promise<NoticeFacts>;
  page(
    userId: string,
    request: { businessId: string | null; before: { at: string; id: string } | null; rows: number },
  ): Promise<PageOutcome>;
  /** null: not theirs, or a kind this API does not know (B527). */
  markRead(userId: string, notificationId: string): Promise<Notification | null>;
  /** Saved settings only (no row = on); null when the caller is not in the business. */
  settings(userId: string, businessId: string): Promise<SavedSetting[] | null>;
  setSetting(
    userId: string,
    businessId: string,
    category: NotificationCategory,
    enabled: boolean,
  ): Promise<SetOutcome>;
  quietHours(userId: string, businessId: string): Promise<QuietHoursOutcome>;
  /** null clears them. */
  setQuietHours(
    userId: string,
    businessId: string,
    quietHours: QuietHours | null,
  ): Promise<QuietHoursOutcome>;
}

/**
 * Sends one push to a person's phones. Same shape as the push integration's PushMessage, kept here
 * because the application layer may not import integrations (boundaries).
 */
export interface PushPort {
  send(message: {
    userId: string;
    businessId: string;
    notificationId: string;
    category: NotificationCategory;
    jobId: string | null;
    /** No title: the usual words of its category. */
    text: { title?: string; body: string } | null;
  }): Promise<void>;
}

/** Whether Apple or Google took a push (B360). error is Expo's short code, never its message. */
export type PushReceipt = { ok: true } | { ok: false; error: string };

/**
 * Reads Expo receipts of kept tickets (B360). Same shape as the push integration's PushReceipts.
 * Ids with no receipt yet are left out.
 */
export interface PushReceiptsPort {
  read(ticketIds: string[]): Promise<Map<string, PushReceipt>>;
}

/** A business postal address as identity keeps it (B113). unit may be missing. */
export interface PostalAddress {
  street: string;
  unit?: string | null | undefined;
  city: string;
  region: string;
  postal_code: string;
  country: string;
}

/** What a customer email needs from the database (B125). */
export type EmailContext =
  | {
      outcome: "found";
      name: string;
      address: PostalAddress | null;
      suppressed: boolean;
      /** The business's logo (B148, files.current_logo), null when it has none. */
      logoId: string | null;
    }
  | { outcome: "not_found" };

/** The unsubscribe pages: run with no caller, only after the token checked out. */
export type UnsubscribeOutcome =
  | { outcome: "found" | "unsubscribed"; name: string }
  | { outcome: "not_found" };

/** What the "on the way" email is made from (B128); techName null when the tech saved none. */
export type OnTheWayFacts =
  | {
      outcome: "send";
      to: string;
      techName: string | null;
      customerName: string | null;
      title: string;
      jobAddress: string | null;
      /** When it was planned for; null: no set time. */
      scheduledAt: string | null;
      timeZone: string;
      name: string;
      phone: string | null;
      address: PostalAddress | null;
      suppressed: boolean;
      logoId: string | null;
    }
  | { outcome: "skipped"; reason: "not_found" | "not_on_the_way" | "no_email" };

/** What the customer paid, line by line (B1009): a part has the customer's price, never its cost. */
export interface ReceiptLines {
  jobCents: Cents;
  /** 0: no fee. */
  serviceFeeCents: Cents;
  parts: { name: string; quantity: number; amountCents: Cents }[];
}

/** What the receipt email is made from (B126): the job as saved when the listener reads it. */
export type ReceiptFacts =
  | {
      outcome: "send";
      to: string;
      /** The hash of `to`, for the link. Personal data: never log it. */
      inbox: string;
      customerName: string | null;
      name: string;
      phone: string | null;
      address: PostalAddress | null;
      suppressed: boolean;
      number: number;
      title: string;
      /** Before tax. */
      amountCents: Cents;
      taxCents: Cents;
      lines: ReceiptLines | null;
      paymentMethod: PaymentMethod | null;
      closedAt: string;
      timeZone: string;
      logoId: string | null;
    }
  | { outcome: "skipped"; reason: "not_found" | "no_email" | "invoiced" };

/** What the receipt page shows (B126). Names are full; the page shortens them. */
export type ReceiptPageFacts =
  | {
      outcome: "found";
      business: { name: string; phone: string | null };
      number: number;
      closedAt: string;
      timeZone: string;
      customerName: string | null;
      address: string | null;
      title: string;
      /** Before tax. */
      amountCents: Cents;
      taxBasisPoints: number;
      taxCents: Cents;
      lines: ReceiptLines | null;
      paymentMethod: PaymentMethod;
      logoId: string | null;
    }
  | { outcome: "expired"; business: { name: string; phone: string | null }; logoId: string | null }
  | { outcome: "not_found" };

/** What the estimate email is made from (B333): the version as it is when the listener reads it. */
export type EstimateEmailFacts =
  | {
      outcome: "send";
      to: string;
      /** Hash of `to`, for the link. It can be guessed back: never log it. */
      inbox: string;
      name: string;
      phone: string | null;
      address: PostalAddress | null;
      suppressed: boolean;
      logoId: string | null;
      timeZone: string;
      number: number;
      customerName: string | null;
      title: string;
      jobAddress: string;
      totalCents: Cents;
      validUntil: string;
    }
  | { outcome: "skipped"; reason: "not_found" | "not_open" | "no_email" | "newer_email" };

/** What settling did (B532): notifications is how many people were told. */
export type SettledEstimateEmail =
  | { outcome: "failed"; notifications: number }
  | { outcome: "cleared" | "unchanged" };

/** The business as the estimate page shows it. */
export interface EstimatePageBusiness {
  name: string;
  phone: string | null;
  city: string | null;
  region: string | null;
}

/** What the estimate page shows (B333). `sent` can still be decided. */
export type EstimatePageFacts =
  | {
      outcome: "found";
      business: EstimatePageBusiness;
      logoId: string | null;
      timeZone: string;
      number: number;
      customerName: string | null;
      title: string;
      status: "sent" | EstimateDecision;
      validUntil: string;
      decidedAt: string | null;
      lines: { text: string; quantity: number; unitCents: Cents; totalCents: Cents }[];
      taxBasisPoints: number;
      taxCents: Cents;
      totalCents: Cents;
      note: string | null;
    }
  | { outcome: "closed"; business: EstimatePageBusiness; logoId: string | null }
  | { outcome: "not_found" };

/** The estimate's email and page (B333), with no caller. */
export interface EstimateRepo {
  /**
   * For the EstimateSent listener, right before it sends: the database keeps whom it goes to. emailId:
   * which email this is; null for an event from before B532.
   */
  facts(
    businessId: string,
    estimateId: string,
    emailId: string | null,
  ): Promise<EstimateEmailFacts>;
  /** The daily limit holds that email back until then (B525). */
  holdEmail(email: {
    businessId: string;
    estimateId: string;
    emailId: string | null;
    until: Date;
  }): Promise<void>;
  /** How that email ended (B532). Safe to repeat: only a change marks the estimate and tells. */
  settleEmail(email: {
    businessId: string;
    estimateId: string;
    emailId: string | null;
    failed: boolean;
  }): Promise<SettledEstimateEmail>;
  /** For the estimate page, after the link token checked out. inbox: null for a link with none. */
  page(businessId: string, estimateId: string, inbox: string | null): Promise<EstimatePageFacts>;
}

/** What the review request email is made from (B127); address null and suppressed are skipped. */
export type ReviewRequestFacts =
  | {
      outcome: "send";
      to: string;
      customerName: string | null;
      techName: string | null;
      name: string;
      phone: string | null;
      address: PostalAddress | null;
      suppressed: boolean;
      placeId: string;
      logoId: string | null;
    }
  | { outcome: "skipped"; reason: "not_found" | "no_email" | "no_place_id" | "too_late" };

/** The review request's read (B127), with no caller. */
export interface ReviewRequestRepo {
  /** For the review request queue item: a done job of this business, closed 24 hours ago at most. */
  facts(businessId: string, jobId: string): Promise<ReviewRequestFacts>;
  /** B692: saves that it waits until then, for the job's page. */
  hold(businessId: string, jobId: string, until: Date): Promise<void>;
}

/** What messaging.alert_stuck_job answers (B201): how many people it told, or why none. */
export type StuckJobAnswer =
  | { outcome: "ok"; notifications: number }
  | { outcome: "skipped"; reason: "not_stuck" };

/** The stuck job alert's write (B201), with no caller. */
export interface StuckJobRepo {
  /** Tells each job.assign holder once, if the job is still on the way after 60 minutes. */
  alert(businessId: string, jobId: string): Promise<StuckJobAnswer>;
}

/** What messaging.tell_job_added answers (B435): how many people it told, or why none. */
export type JobAddedAnswer =
  | { outcome: "ok"; notifications: number }
  | { outcome: "skipped"; reason: "gone" };

/** The notice of a job a tech added (B435), with no caller. */
export interface JobAddedRepo {
  /** Tells each person who sees every job once, but the one who added it; none if it was undone. */
  tell(businessId: string, jobId: string): Promise<JobAddedAnswer>;
}

/** The day's facts in the business time zone, counted up to the send (B294). */
export interface DaySummary {
  day: string;
  jobsDone: number;
  moneyIn: { method: PaymentMethod; cents: Cents }[];
  open: number;
  stuck: number;
}

export type EveningSummaryAnswer =
  | {
      outcome: "ok";
      businessName: string;
      summary: DaySummary;
      notifications: SavedNotification[];
    }
  | { outcome: "skipped"; reason: "already_sent" | "too_late" | "not_due" | "not_found" };

/** The evening summary's write (B294), with no caller. */
export interface EveningSummaryRepo {
  /** Marks the day sent and writes a center row to each owner with the category on. */
  send(businessId: string, day: string): Promise<EveningSummaryAnswer>;
}

export interface EmailRepo {
  /** As the caller: refused unless they are an active member of the business. */
  context(userId: string, businessId: string, email: string): Promise<EmailContext>;
  /** With no caller (an outbox listener): the job's on_the_way event of this business. */
  onTheWayFacts(businessId: string, jobId: string, eventId: string): Promise<OnTheWayFacts>;
  /** With no caller: how the last try of this move ended. The job says so while nobody was told (B686). */
  settleOnTheWay(move: {
    businessId: string;
    jobId: string;
    eventId: string;
    told: boolean;
  }): Promise<void>;
  /** The name of a live business, for the unsubscribe page. */
  unsubscribeTarget(businessId: string): Promise<UnsubscribeOutcome>;
  /** Adds the address to the business's list (once). */
  unsubscribe(businessId: string, email: string): Promise<UnsubscribeOutcome>;
}

/** Why the owner can't send a receipt (B717). */
export const receiptRefusals = [
  "not_found",
  "illegal",
  "job_invoiced",
  "no_customer_email",
  "no_business_address",
] as const;
export type ReceiptRefusal = (typeof receiptRefusals)[number];

/** The owner's side of a receipt (B717), as the caller with their rights of now. */
export interface ReceiptAsksRepo {
  /**
   * Writes JobDone once per key; nothing while one is on its way or waits. Throws 429 when the hour is full.
   */
  ask(
    userId: string,
    input: { businessId: string; jobId: string; customerEmail?: string | undefined },
    once: { key: string; requestHash: string },
  ): Promise<Result<void, ReceiptRefusal | "idempotency_key_reused">>;
  /** The receipt as it is now; null: not theirs to see, or the job is not done. */
  state(userId: string, businessId: string, jobId: string): Promise<Receipt | null>;
}

/** The receipt's reads (B126), with no caller. */
export interface ReceiptRepo {
  /** For the JobDone listener: the job's done event of this business. */
  facts(businessId: string, jobId: string, eventId: string): Promise<ReceiptFacts>;
  /** For the receipt page, after the link token checked out. */
  page(businessId: string, jobId: string, inbox: string | null): Promise<ReceiptPageFacts>;
  /** B319: saves that the job's receipt went out; a second mark keeps the first time. */
  markSent(businessId: string, jobId: string): Promise<void>;
  /** B692: saves that it waits until then; not once it was sent or failed. */
  hold(businessId: string, jobId: string, until: Date): Promise<void>;
  /** B692: saves that it won't go out by itself; not once it was sent. */
  markFailed(businessId: string, jobId: string): Promise<void>;
}

/**
 * Same shape as the email integration's EmailMessage, kept here because the application layer
 * may not import integrations (boundaries).
 */
export interface CustomerEmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
  senderName?: string;
  replyTo?: string;
  unsubscribeUrl?: string;
  /** The same for a retry, and counted once by it (B684). Never an address in it. */
  idempotencyKey: string;
  attachments?: { fileName: string; bytes: Uint8Array; mimeType: string }[];
}

/** Sends one email. Same shape as the email integration's EmailSender (boundaries, as above). */
export interface EmailPort {
  send(message: CustomerEmailMessage): Promise<unknown>;
}

/** Counts a customer email for its business and sends it (B684). The customer emails get only this one. */
export interface CountedEmailPort {
  send(request: { businessId: string; message: CustomerEmailMessage }): Promise<void>;
}

/** A person's push tokens (B73). Tokens are never logged. */
export interface PushTokensRepo {
  /**
   * Saves the token for the caller, or moves it to them; keeps their 10 newest. Pushes go to it
   * only while the session lives (B512); null when the access token names none.
   */
  register(userId: string, token: string, sessionId: string | null): Promise<void>;
  /** Deletes the caller's own row only. */
  remove(userId: string, token: string): Promise<void>;
}

/** The kept push tickets of a business (B360), with no caller. */
export interface PushTicketsRepo {
  /** Ticket ids sent 15 minutes ago or more and under 24 hours, oldest first, at most max. */
  due(businessId: string, max: number): Promise<string[]>;
  /** done tickets go, gone ones forget their token, past 24 hours go. Counts. */
  settle(
    businessId: string,
    done: string[],
    gone: string[],
  ): Promise<{ forgotten: number; expired: number }>;
}

// Push port. Business code depends on this interface, never on a vendor SDK.
import type { NotificationCategory } from "@jovi/shared";

/** Tapping opens the job (F17). No text, or one with no title: the words of the category. */
export interface PushMessage {
  userId: string;
  businessId: string;
  notificationId: string;
  category: NotificationCategory;
  jobId: string | null;
  /** Shown on a locked phone, where no app code runs (B208). Never logged. */
  text: { title?: string; body: string } | null;
}

export interface PushSender {
  send(message: PushMessage): Promise<void>;
}

/** The phones of a person (messaging keeps them). The integration imports no module. */
export interface PushDevices {
  /** The person's push tokens; none for a deleted account. Never logged. */
  tokensOf(userId: string): Promise<string[]>;
  /** Expo said these phones are gone (DeviceNotRegistered). */
  forget(tokens: string[]): Promise<void>;
  /** Expo took these messages (ok tickets); their receipts are read later (B360). */
  keepTickets(notificationId: string, tickets: PushTicket[]): Promise<void>;
}

/** An ok Expo ticket and the token it was sent to. Never logged. */
export interface PushTicket {
  ticketId: string;
  token: string;
}

/** Whether Apple or Google took a push. error is Expo's short code, or "unknown". */
export type PushReceipt = { ok: true } | { ok: false; error: string };

/** Reads Expo receipts of kept tickets. Ids with no receipt yet are left out. */
export interface PushReceipts {
  read(ticketIds: string[]): Promise<Map<string, PushReceipt>>;
}

export type PushFailReason = "rejected" | "not_allowed" | "unavailable";

/** A failed push. Holds no token, title or body: callers report it. */
export class PushSendFailed extends Error {
  readonly reason: PushFailReason;
  readonly status: number | undefined;

  constructor(reason: PushFailReason, status?: number) {
    super(status === undefined ? "Push provider call failed" : `Push provider answered ${status}`);
    this.name = "PushSendFailed";
    this.reason = reason;
    this.status = status;
  }
}

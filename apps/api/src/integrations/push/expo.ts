// Expo push adapter (B73). Tests pass a fake fetch; nothing here may log a token, title or body.
import { type NotificationCategory, offerPushCategory, pushChannelOf } from "@jovi/shared";
import type { Logger } from "../../platform/logger";
import { type MascotPicture, mascotUrl } from "../../platform/mascot";
import {
  type PushDevices,
  type PushFailReason,
  type PushMessage,
  type PushSender,
  PushSendFailed,
  type PushTicket,
} from "./port";
import { categoryWords } from "./words";

const url = "https://exp.host/--/api/v2/push/send";
const timeoutMs = 10_000;

interface ExpoOptions {
  accessToken: string;
  devices: PushDevices;
  fetch: typeof globalThis.fetch;
  logger: Logger;
  /** The public web address, for pictures; null: none. */
  webAddress: string | null;
}

/** The notices with the mascot's face (B547): a new job, a split job, a closed week. No others. */
const faceOf: Partial<Record<NotificationCategory, MascotPicture>> = {
  job_offer: "face",
  job_closed: "face-happy",
  week_closed: "face",
};

/** Why a send call failed, from Expo's HTTP status. */
function reasonFor(status: number): PushFailReason {
  if (status === 400 || status === 413 || status === 422) return "rejected";
  if (status === 401 || status === 403) return "not_allowed";
  return "unavailable";
}

/**
 * One Expo message per token. job_offer breaks through Focus on iOS (F17) and has the Accept and
 * Can't buttons (B361); `data` holds the ids a button press needs, never text.
 */
function messagesFor(message: PushMessage, tokens: string[], webAddress: string | null) {
  const offer = message.category === offerPushCategory;
  const face = faceOf[message.category];
  // Android shows it; an iPhone needs an extension in the app first (B551).
  const image = face ? mascotUrl(webAddress, face) : null;
  return tokens.map((to) => ({
    to,
    title: message.text?.title ?? categoryWords[message.category],
    body: message.text?.body ?? "",
    data: {
      notificationId: message.notificationId,
      category: message.category,
      jobId: message.jobId,
      businessId: message.businessId,
      userId: message.userId,
    },
    ...(offer ? { categoryId: offerPushCategory } : {}),
    ...(image ? { richContent: { image } } : {}),
    sound: "default",
    channelId: pushChannelOf[message.category],
    priority: offer ? "high" : "default",
    interruptionLevel: offer ? "time-sensitive" : "active",
  }));
}

type Ticket = { status?: unknown; id?: unknown; details?: { error?: unknown } } | undefined;

/** Expo's ticket ids are short; anything else is not kept (the column takes 1 to 100). */
const goodId = (id: unknown): id is string =>
  typeof id === "string" && id.length >= 1 && id.length <= 100;

/**
 * Tickets come back in the order sent. DeviceNotRegistered means the phone is gone; any other
 * error, or a missing ticket, fails the push. Undefined when the answer has no ticket list.
 */
function readTickets(tickets: unknown, tokens: string[]) {
  if (!Array.isArray(tickets)) return undefined;
  const gone: string[] = [];
  const ok: PushTicket[] = [];
  let failed = false;
  tokens.forEach((token, i) => {
    const ticket = tickets[i] as Ticket;
    if (ticket?.status === "ok") {
      if (goodId(ticket.id)) ok.push({ ticketId: ticket.id, token });
      return;
    }
    if (ticket?.details?.error === "DeviceNotRegistered") gone.push(token);
    else failed = true;
  });
  return { ok, gone, failed };
}

export function createExpoPushSender({
  accessToken,
  devices,
  webAddress,
  fetch,
  logger,
}: ExpoOptions): PushSender {
  /** Expo took the push: a throw here would make the queue send it again, so it only logs. */
  async function keep(notificationId: string, ok: PushTicket[]) {
    try {
      await devices.keepTickets(notificationId, ok);
    } catch (error) {
      // Only the error's name: its message may hold the tokens.
      logger.error("push tickets not kept", {
        notificationId,
        tickets: ok.length,
        error: error instanceof Error ? error.name : "unknown",
      });
    }
  }

  return {
    async send(message) {
      const tokens = await devices.tokensOf(message.userId);
      if (tokens.length === 0) return;

      let answer: Response;
      try {
        answer = await fetch(url, {
          method: "POST",
          headers: {
            authorization: `Bearer ${accessToken}`,
            "content-type": "application/json",
            accept: "application/json",
          },
          body: JSON.stringify(messagesFor(message, tokens, webAddress)),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch {
        // Not kept as cause: the error may hold the request.
        throw new PushSendFailed("unavailable");
      }
      if (!answer.ok) throw new PushSendFailed(reasonFor(answer.status), answer.status);

      const json = (await answer.json().catch(() => undefined)) as { data?: unknown } | undefined;
      const tickets = readTickets(json?.data, tokens);
      if (!tickets) throw new PushSendFailed("unavailable", answer.status);
      // Keep first: the receipts of what Expo took are read later, whatever else failed.
      if (tickets.ok.length > 0) await keep(message.notificationId, tickets.ok);
      // Then forget: a gone phone is gone even when another ticket failed.
      if (tickets.gone.length > 0) await devices.forget(tickets.gone);
      // Not the ticket's message: Expo may echo the token in it.
      if (tickets.failed) throw new PushSendFailed("unavailable");
    },
  };
}

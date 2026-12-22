// Expo push adapter (B73). Tests pass a fake fetch; nothing here may log a token, title or body.
import { pushChannelOf } from "@jovi/shared";
import {
  type PushDevices,
  type PushFailReason,
  type PushMessage,
  type PushSender,
  PushSendFailed,
} from "./port";
import { categoryWords } from "./words";

const url = "https://exp.host/--/api/v2/push/send";
const timeoutMs = 10_000;

interface ExpoOptions {
  accessToken: string;
  devices: PushDevices;
  fetch: typeof globalThis.fetch;
}

function reasonFor(status: number): PushFailReason {
  if (status === 400 || status === 413 || status === 422) return "rejected";
  if (status === 401 || status === 403) return "not_allowed";
  return "unavailable";
}

/** One Expo message per token. job_offer breaks through Focus on iOS (F17). */
function messagesFor(message: PushMessage, tokens: string[]) {
  const offer = message.category === "job_offer";
  return tokens.map((to) => ({
    to,
    title: message.text?.title ?? categoryWords[message.category],
    body: message.text?.body ?? "",
    data: {
      notificationId: message.notificationId,
      category: message.category,
      jobId: message.jobId,
    },
    sound: "default",
    channelId: pushChannelOf[message.category],
    priority: offer ? "high" : "default",
    interruptionLevel: offer ? "time-sensitive" : "active",
  }));
}

/** Tickets come back in the order sent; DeviceNotRegistered means the phone is gone. */
function goneTokens(tickets: unknown, tokens: string[]): string[] | undefined {
  if (!Array.isArray(tickets)) return undefined;
  return tokens.filter((_, i) => {
    const ticket = tickets[i] as { details?: { error?: unknown } } | undefined;
    return ticket?.details?.error === "DeviceNotRegistered";
  });
}

export function createExpoPushSender({ accessToken, devices, fetch }: ExpoOptions): PushSender {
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
          body: JSON.stringify(messagesFor(message, tokens)),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch {
        // Not kept as cause: the error may hold the request.
        throw new PushSendFailed("unavailable");
      }
      if (!answer.ok) throw new PushSendFailed(reasonFor(answer.status), answer.status);

      const json = (await answer.json().catch(() => undefined)) as { data?: unknown } | undefined;
      const gone = goneTokens(json?.data, tokens);
      if (!gone) throw new PushSendFailed("unavailable", answer.status);
      if (gone.length > 0) await devices.forget(gone);
    },
  };
}

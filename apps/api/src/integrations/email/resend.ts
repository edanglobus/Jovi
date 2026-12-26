// Resend adapter (ADR 0020). Tests pass a fake fetch; nothing here may log a message or the key.
import { checkMessage, type EmailFailReason, type EmailSender, EmailSendFailed } from "./port";

const url = "https://api.resend.com/emails";
const timeoutMs = 10_000;

interface ResendOptions {
  apiKey: string;
  /** EMAIL_FROM: a@b.c or Name <a@b.c>. */
  from: string;
  fetch: typeof globalThis.fetch;
}

/** The address part of EMAIL_FROM. */
const addressOf = (from: string) => from.match(/<([^>]+)>\s*$/)?.[1] ?? from.trim();

/** Drops control characters, line and paragraph separators, quotes, <> and backslash (header safety). */
const cleanName = (name: string) => name.replace(/[\p{Cc}\p{Zl}\p{Zp}"<>\\]/gu, "");

/** The 429s that last until a new day or month. `rate_limit_exceeded` is only a busy second. */
const quotaNames: unknown[] = ["daily_quota_exceeded", "monthly_quota_exceeded"];

/** Resend's name for the error; undefined when it is not JSON. */
async function nameOf(answer: Response): Promise<unknown> {
  const json = (await answer.json().catch(() => undefined)) as
    | { name?: unknown }
    | null
    | undefined;
  return json?.name;
}

/**
 * A 400 or 422 is about one bad address only when it names the `to` field, or is JSON without a
 * message. Anything else (a bad `from`, an answer we can't read) may be our side, so it must alert.
 * The message may hold an address: read here, never kept.
 */
async function reasonFor(answer: Response): Promise<EmailFailReason> {
  const { status } = answer;
  if (status === 400 || status === 422) {
    const json = (await answer.json().catch(() => undefined)) as
      | { message?: unknown }
      | null
      | undefined;
    if (json === undefined) return "not_allowed";
    const message = json?.message;
    return typeof message !== "string" || message === "" || message.includes("`to`")
      ? "rejected"
      : "not_allowed";
  }
  if (status === 429) {
    return quotaNames.includes(await nameOf(answer)) ? "quota" : "unavailable";
  }
  // Another 409, like `concurrent_idempotent_requests`: the first try may still fail.
  if (status === 409) {
    const isTaken = (await nameOf(answer)) === "invalid_idempotent_request";
    return isTaken ? "already_sent" : "unavailable";
  }
  if (status === 401 || status === 403) return "not_allowed";
  return "unavailable";
}

export function createResendEmailSender({ apiKey, from, fetch }: ResendOptions): EmailSender {
  return {
    async send(message) {
      checkMessage(message);
      const body = {
        from: message.senderName ? `"${cleanName(message.senderName)}" <${addressOf(from)}>` : from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        ...(message.html !== undefined && { html: message.html }),
        ...(message.replyTo !== undefined && { reply_to: message.replyTo }),
        ...(message.unsubscribeUrl !== undefined && {
          headers: {
            "List-Unsubscribe": `<${message.unsubscribeUrl}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
        }),
        ...(message.attachments?.length && {
          attachments: message.attachments.map((file) => ({
            filename: file.fileName,
            content_type: file.mimeType,
            content: Buffer.from(file.bytes).toString("base64"),
          })),
        }),
      };
      const headers: Record<string, string> = {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      };
      if (message.idempotencyKey) headers["idempotency-key"] = message.idempotencyKey;

      let answer: Response;
      try {
        answer = await fetch(url, {
          method: "POST",
          headers,
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch {
        // Not kept as cause: the error may hold the request.
        throw new EmailSendFailed("unavailable");
      }
      if (!answer.ok) throw new EmailSendFailed(await reasonFor(answer), answer.status);

      const json = (await answer.json().catch(() => undefined)) as { id?: unknown } | undefined;
      if (typeof json?.id !== "string" || json.id === "") {
        throw new EmailSendFailed("unavailable", answer.status);
      }
      return { providerMessageId: json.id };
    },
  };
}

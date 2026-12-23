// What both apps' invite forms and waiting lists decide the same way (B480, moved down from the
// web). No words here: each app has its own.
// Spec: agent-os/specs/2026-12-23-1434-phone-team-invites
import { customerEmailSchema } from "./contract/customers";
import type { InviteChannel, PendingInvite } from "./contract/identity";
import { err, ok, type Result } from "./errors";
import { smsUrl, toE164, whatsAppUrl } from "./phone";

/** Where an invite goes, as the API takes it. */
export type InviteContact =
  | { channel: "text" | "whatsapp"; phone: string }
  | { channel: "email"; email: string };

export type InviteContactError = "phone_invalid" | "email_invalid";

/** Checks only the contact of the picked way; the other field may hold anything. */
export function checkInviteContact(typed: {
  channel: InviteChannel;
  phone: string;
  email: string;
}): Result<InviteContact, InviteContactError> {
  const { channel } = typed;
  if (channel === "email") {
    const email = customerEmailSchema.safeParse(typed.email);
    return email.success ? ok({ channel, email: email.data }) : err("email_invalid");
  }
  const phone = toE164(typed.phone);
  return phone.ok ? ok({ channel, phone: phone.value }) : err("phone_invalid");
}

/** The address that opens Messages or WhatsApp with the message typed; null when nothing can open. */
export function inviteAppUrl(
  channel: InviteChannel,
  phone: string | null,
  message: string,
): string | null {
  if (phone === null || channel === "email") return null;
  return channel === "text" ? smsUrl(phone, message) : whatsAppUrl(phone, message);
}

const WAYS: readonly InviteChannel[] = ["text", "whatsapp", "email"];

/** Every way to send it, the one that was used first. */
export const inviteWays = (used: InviteChannel): InviteChannel[] => [
  used,
  ...WAYS.filter((way) => way !== used),
];

/** The API's word, or the clock's: a link can run out while the page is open. */
export const isInviteExpired = (
  invite: Pick<PendingInvite, "expired" | "expiresAt">,
  now: Date,
): boolean => invite.expired || Date.parse(invite.expiresAt) <= now.getTime();

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** Whole days, rounded up. The pages' clock moves once a minute, so one is taken off first. */
export function inviteDaysLeft(invite: Pick<PendingInvite, "expiresAt">, now: Date): number {
  const left = Date.parse(invite.expiresAt) - now.getTime() - MINUTE_MS;
  return Math.max(1, Math.ceil(left / DAY_MS));
}

/** refused: access is gone. used: they joined. gone: no such invite. unsure: the old link may be dead. */
export type ResendEnd = "refused" | "used" | "gone" | "unsure";

/** How a failed resend leaves the old link; null: it still works. */
export function resendEnd(code: string): ResendEnd | null {
  switch (code) {
    // The API said no before it changed anything.
    case "already_member":
    case "rate_limited":
    case "validation_failed":
      return null;
    case "forbidden":
    case "permission_denied":
    case "no_business":
      return "refused";
    case "invite_used":
      return "used";
    case "not_found":
      return "gone";
    default:
      return "unsure";
  }
}

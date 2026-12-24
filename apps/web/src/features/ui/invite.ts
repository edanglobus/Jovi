// Invite a tech by text, WhatsApp or email (B103, B290, B479): the form's checks, the message, the
// words of a failure and the calls. Team and setup share it. The API decides.
import {
  checkInviteContact,
  createInvite,
  DEFAULT_LOCALE,
  getBusinessSplit,
  type InviteChannel,
  type InviteContact,
  oneLine,
  PRODUCT_NAME,
  resendEnd,
  resendInvite,
  valueOrThrow,
} from "@jovi/shared";
import { getApi } from "../../api";
import { t } from "../../i18n";
import { percentBody, type ShareChoice } from "./share-choice";

export type InviteForm = {
  name: string;
  channel: InviteChannel;
  /** Both are kept while the way changes; only the one of the picked way is checked and sent. */
  phone: string;
  email: string;
  share: ShareChoice;
};
export const EMPTY_INVITE: InviteForm = {
  name: "",
  channel: "text",
  phone: "",
  email: "",
  share: { kind: "default" },
};

export type NewInvite = InviteContact & { name: string; techPercent?: number };
export type InviteErrors = { name?: string; phone?: string; email?: string };
export type InviteCheck = { ok: true; invite: NewInvite } | { ok: false; errors: InviteErrors };
export type ContactCheck =
  | { ok: true; contact: InviteContact }
  | { ok: false; errors: InviteErrors };

/** The contact of the picked way as the API takes it, or its line. */
export function checkContact(form: InviteForm): ContactCheck {
  const checked = checkInviteContact(form);
  if (checked.ok) return { ok: true, contact: checked.value };
  return {
    ok: false,
    errors:
      checked.error === "email_invalid"
        ? { email: t("team.invite.emailInvalid") }
        : { phone: t("team.invite.phoneInvalid") },
  };
}

/** The invite's body, or every wrong field's line. Business default sends no percent. */
export function checkInvite(form: InviteForm): InviteCheck {
  const checked = checkContact(form);
  const name = oneLine(form.name);
  if (!checked.ok || name === "") {
    return {
      ok: false,
      errors: {
        ...(name === "" && { name: t("team.invite.nameMissing") }),
        ...(!checked.ok && checked.errors),
      },
    };
  }
  const techPercent = percentBody(form.share);
  return {
    ok: true,
    invite: { ...checked.contact, name, ...(techPercent !== null && { techPercent }) },
  };
}

/** What the owner's message says. Never who invites or the percent (issue 539). */
export const inviteMessage = (businessName: string | null, link: string): string =>
  businessName === null
    ? t("team.invite.messageNoName", { product: PRODUCT_NAME, link })
    : t("team.invite.message", { name: businessName, product: PRODUCT_NAME, link });

/**
 * What the picked way sends, with a stand-in for the link. Null: an email with no business name yet.
 * The API writes the email.
 */
export function messageText(
  { businessName, form }: { businessName: string | null; form: InviteForm },
  link: string,
): string | null {
  if (form.channel !== "email") return inviteMessage(businessName, link);
  return businessName === null
    ? null
    : t("team.invite.emailMessage", { name: businessName, product: PRODUCT_NAME });
}

const INVITE_ERRORS: Record<string, Parameters<typeof t>[0]> = {
  already_member: "team.invite.alreadyMember",
  rate_limited: "team.invite.limited",
  validation_failed: "team.invite.checkFields",
  service_unavailable: "team.member.network",
};
/** The short reason for an invite that was not made. */
export const inviteErrorText = (code: string): string =>
  t(INVITE_ERRORS[code] ?? "team.invite.failed");

/** The reason for a refused resend or cancel when the invite itself is gone, else null. */
export function inviteGoneText(code: string, name: string): string | null {
  const end = resendEnd(code);
  if (end === "used") return t("team.invite.used", { name });
  return end === "gone" ? t("team.invite.gone") : null;
}

/** Access is gone (every 403): nothing read before may stay on screen. */
export const isRefused = (code: string): boolean => resendEnd(code) === "refused";

/**
 * Why a failed resend ends the form, or null when the old link still works. With no clear answer the
 * new invite may be there and the old link and id dead: only the waiting list knows.
 */
export function resendEndText(code: string, name: string): string | null {
  if (resendEnd(code) === null) return null;
  if (isRefused(code)) return t("team.noAccess");
  return inviteGoneText(code, name) ?? t("team.again.unsure");
}

/** "Dec 29" in the browser's zone (these pages read no business time zone). */
export const inviteDay = (at: string): string =>
  new Intl.DateTimeFormat(DEFAULT_LOCALE, { month: "short", day: "numeric" }).format(new Date(at));

/** `POST /v1/invites`. The link comes back once, here; it is never asked again. */
export const sendInvite = async (businessId: string, invite: NewInvite) =>
  valueOrThrow(await getApi().call(createInvite, { body: { businessId, ...invite } }));

/** A new link in place of the old one, to the same or another contact. */
export const sendInviteAgain = async (
  businessId: string,
  inviteId: string,
  contact: InviteContact,
) =>
  valueOrThrow(
    await getApi().call(resendInvite, { params: { inviteId }, body: { businessId, ...contact } }),
  );

/** The business default tech percent (B254). */
export const readSplit = async (businessId: string) =>
  valueOrThrow(await getApi().call(getBusinessSplit, { params: { businessId } }));

/** Under Team's key (`teamKey`), so a change of the team reads it again. */
export const splitQuery = (businessId: string | null) => ({
  queryKey: ["team", businessId, "split"] as const,
  queryFn: () => readSplit(businessId as string),
  enabled: businessId !== null,
});

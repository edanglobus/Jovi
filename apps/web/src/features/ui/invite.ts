// Invite a technician by phone (B103 Team invite, B290 setup step 3): the form, its checks, the
// failed send's words and the call. Moved down from team so setup shares it. The API decides.
import { createInvite, toE164, valueOrThrow } from "@jovi/shared";
import { getApi } from "../../api";
import { t } from "../../i18n";

export type InviteForm = { phone: string; name: string; share: string };
export const EMPTY_INVITE: InviteForm = { phone: "", name: "", share: "" };

export type InviteBody = { phone: string; name: string; techPercent?: number };
export type InviteErrors = Partial<Record<keyof InviteForm, string>>;
export type InviteCheck = { ok: true; invite: InviteBody } | { ok: false; errors: InviteErrors };

/** Shown once after a 201 (the join link); never kept past the page or dialog. */
export type SentInvite = { link: string; name: string; phone: string };

/** Send invite is on once phone and name are typed; the rest is checked on send. */
export const canSendInvite = (form: InviteForm): boolean =>
  form.phone.trim() !== "" && form.name.trim() !== "";

// A whole percent, "40" or "40%" (spec F4: whole numbers 0 to 100).
const wholePercent = /^\d{1,3}%?$/;

/** The invite body, or each field's error. An empty share sends no percent (business default). */
export function checkInvite(form: InviteForm): InviteCheck {
  const errors: InviteErrors = {};
  const phone = toE164(form.phone);
  if (!phone.ok) errors.phone = t("team.invite.phoneInvalid");
  const name = form.name.trim();
  if (name === "") errors.name = t("team.invite.nameMissing");
  const share = form.share.trim();
  const percent = Number.parseInt(share, 10);
  if (share !== "" && (!wholePercent.test(share) || percent > 100)) {
    errors.share = t("team.invite.shareInvalid");
  }
  if (!phone.ok || Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    invite: { phone: phone.value, name, ...(share !== "" && { techPercent: percent }) },
  };
}

const INVITE_ERRORS: Record<string, Parameters<typeof t>[0]> = {
  already_member: "team.invite.alreadyMember",
  validation_failed: "team.invite.checkFields",
  service_unavailable: "team.invite.network",
};

/** The short reason for a failed send. */
export const inviteErrorText = (code: string): string =>
  t(INVITE_ERRORS[code] ?? "team.invite.failed");

/** `POST /v1/invites`. The token comes back once, here; it is never asked again. */
export const sendInvite = async (businessId: string, invite: InviteBody) =>
  valueOrThrow(await getApi().call(createInvite, { body: { businessId, ...invite } }));

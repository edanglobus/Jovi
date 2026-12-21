// Invite a tech from the phone (B38, design 252:9095 and 252:9175): the Me row, the form, its
// checks, createInvite and the share sheet's words. The API decides; this words it.
// Spec: agent-os/specs/2026-12-21-0300-invite-a-tech-phone
import {
  type ApiClient,
  createInvite,
  DEFAULT_TECH_PERCENT,
  getBusinessSplit,
  INVITE_NAME_MAX,
  inviteLink,
  toE164,
} from "@jovi/shared";
import { t } from "../../i18n";

type Call = ApiClient["call"];

const MIN_PERCENT = 0;
const MAX_PERCENT = 100;
/** Who may invite (product-spec 8.6). Display only: the API checks. */
const INVITES = "team.manage";

export type SharePick = { kind: "default" } | { kind: "custom"; percent: number };

export interface InviteDraft {
  name: string;
  phone: string;
  pick: SharePick;
}

export type InviteErrors = { name?: string; phone?: string };

export type InviteOutcome =
  | { kind: "shared" }
  | { kind: "invalid"; errors: InviteErrors }
  | { kind: "failed"; text: string };

/** The Me tab's "Invite a tech" row: the first business, by id, where the token gives team.manage. */
export function inviteTechEntry(
  businesses: Readonly<Record<string, readonly string[]>>,
): { label: string; href: `/team/invite/${string}` } | null {
  const [businessId] = Object.keys(businesses)
    .filter((id) => businesses[id]?.includes(INVITES))
    .sort();
  if (businessId === undefined) return null;
  return { label: t("team.invite.entry"), href: `/team/invite/${businessId}` };
}

/** The business default tech percent for "Business default {n}%", or null when the read failed. */
export async function readBusinessDefault(deps: {
  call: Call;
  businessId: string;
}): Promise<number | null> {
  const answer = await deps.call(getBusinessSplit, { params: { businessId: deps.businessId } });
  return answer.ok ? answer.value.split.defaultTechPercent : null;
}

export const newInvite = (): InviteDraft => ({ name: "", phone: "", pick: { kind: "default" } });

/** Custom keeps its percent when picked again, else starts at the business default. */
export const pickCustom = (draft: InviteDraft, businessDefault: number | null): InviteDraft =>
  draft.pick.kind === "custom"
    ? draft
    : { ...draft, pick: { kind: "custom", percent: businessDefault ?? DEFAULT_TECH_PERCENT } };

export const pickDefault = (draft: InviteDraft): InviteDraft => ({
  ...draft,
  pick: { kind: "default" },
});

/** The stepper: one whole percent at a time, never below 0 or above 100. */
export function stepShare(draft: InviteDraft, by: 1 | -1): InviteDraft {
  if (draft.pick.kind !== "custom") return draft;
  const percent = Math.min(MAX_PERCENT, Math.max(MIN_PERCENT, draft.pick.percent + by));
  return { ...draft, pick: { kind: "custom", percent } };
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";

export function inviteView(draft: InviteDraft, read: { businessDefault: number | null }) {
  const first = firstName(draft.name);
  return {
    title: t("team.invite.title"),
    nameLabel: t("team.invite.name"),
    phoneLabel: t("team.invite.phone"),
    shareLabel: t("team.invite.share"),
    defaultChoice: {
      label:
        read.businessDefault === null
          ? t("team.invite.default")
          : t("team.invite.defaultPercent", { percent: read.businessDefault }),
      picked: draft.pick.kind === "default",
    },
    customChoice: {
      label: first === "" ? t("team.invite.custom") : t("team.invite.customFor", { name: first }),
      hint: t("team.invite.customHint"),
      picked: draft.pick.kind === "custom",
      percent:
        draft.pick.kind === "custom"
          ? draft.pick.percent
          : (read.businessDefault ?? DEFAULT_TECH_PERCENT),
      less: t("team.invite.less"),
      more: t("team.invite.more"),
    },
    note: t("team.invite.note"),
    send: t("team.invite.send"),
  };
}

export type InviteView = ReturnType<typeof inviteView>;

function checkDraft(draft: InviteDraft) {
  const errors: InviteErrors = {};
  const name = draft.name.trim();
  if (name === "" || name.length > INVITE_NAME_MAX) errors.name = t("team.invite.nameMissing");
  const phone = toE164(draft.phone);
  if (!phone.ok) errors.phone = t("team.invite.phoneInvalid");
  if (!phone.ok || errors.name) return { ok: false as const, errors };
  return { ok: true as const, name, phone: phone.value };
}

const FAILED_TEXT: Record<string, Parameters<typeof t>[0]> = {
  validation_failed: "team.invite.checkFields",
  service_unavailable: "team.invite.offline",
};

/**
 * Checks the form, sends createInvite (no techPercent for Business default), then opens the
 * share sheet with the business name and the link only. The token lives only in this call.
 */
export async function shareInvite(
  deps: {
    call: Call;
    share: (content: { title?: string; message: string }) => Promise<unknown>;
    businessId: string;
    businessName: string;
  },
  draft: InviteDraft,
): Promise<InviteOutcome> {
  const checked = checkDraft(draft);
  if (!checked.ok) return { kind: "invalid", errors: checked.errors };
  const answer = await deps.call(createInvite, {
    body: {
      businessId: deps.businessId,
      name: checked.name,
      phone: checked.phone,
      ...(draft.pick.kind === "custom" && { techPercent: draft.pick.percent }),
    },
  });
  if (!answer.ok) {
    if (answer.error.code === "already_member") {
      return { kind: "invalid", errors: { phone: t("team.invite.alreadyMember") } };
    }
    return { kind: "failed", text: t(FAILED_TEXT[answer.error.code] ?? "team.invite.failed") };
  }
  const business = deps.businessName;
  try {
    await deps.share({
      title: t("team.invite.shareTitle", { business }),
      message: t("team.invite.shareMessage", { business, link: inviteLink(answer.value.token) }),
    });
  } catch {
    // The invite stays: the web team page can send it again (B114).
    return { kind: "failed", text: t("team.invite.shareFailed") };
  }
  return { kind: "shared" };
}

// The owner web's Team page (B103, design Team & roles, Invite person modal): which business,
// the rows and header words, the invite form checks and the page state. The API decides who is
// on the team and what an invite makes; this only asks and shows.
// Spec: agent-os/specs/2026-12-15-2150-web-team-settings
import {
  type BusinessActions,
  DEFAULT_LOCALE,
  type PendingInvite,
  type TeamMember,
  toE164,
} from "@jovi/shared";
import { t } from "../../i18n";
import { type PageState, type PillTone, pageState, phoneText, viewAllBusiness } from "../ui";

/** The business the page shows: the first by id with team.manage. Display only, the API decides. */
export const teamBusiness = (businesses: BusinessActions): string | null =>
  viewAllBusiness(businesses, "team.manage");

export type TeamRow = {
  key: string;
  kind: "member" | "invite";
  name: string;
  phone: string;
  role: string;
  takesJobs: string;
  share: string;
  /** The pill's words. */
  status: string;
  tone: PillTone;
  /** "Invite sent Dec 15" for invites, null for members. */
  sent: string | null;
  /** A tech's row opens the member drawer; those who manage and invites have no action. */
  opens: boolean;
};

const percentText = (percent: number): string => t("team.share", { percent });

/** "Dec 15" in the browser's zone (the page reads no business time zone). */
const sentDate = (at: string): string =>
  new Intl.DateTimeFormat(DEFAULT_LOCALE, { month: "short", day: "numeric" }).format(new Date(at));

function memberRow(member: TeamMember): TeamRow {
  const phone = phoneText(member.phone);
  return {
    key: member.userId,
    kind: "member",
    // A person who never gave a name shows by phone.
    name: member.name ?? phone,
    phone,
    role: member.roleName,
    takesJobs: member.takesJobs ? t("team.yes") : t("team.no"),
    share: member.manages
      ? t("team.noShare")
      : member.techPercent === null
        ? t("team.shareDefault", { percent: member.percentInUse })
        : percentText(member.techPercent),
    status: member.active ? t("team.status.active") : t("team.status.disabled"),
    tone: member.active ? "accent" : "muted",
    sent: null,
    opens: !member.manages,
  };
}

function inviteRow(invite: PendingInvite): TeamRow {
  return {
    key: invite.id,
    kind: "invite",
    name: invite.name,
    phone: phoneText(invite.phone),
    // Invites make technicians only in V0 (no other role can be invited).
    role: t("team.role.technician"),
    takesJobs: t("team.yes"),
    share: percentText(invite.techPercent),
    status: invite.expired ? t("team.status.expired") : t("team.status.invited"),
    tone: invite.expired ? "muted" : "warning",
    sent: t("team.sent", { date: sentDate(invite.sentAt) }),
    opens: false,
  };
}

/** Members in API order, then invites in API order. */
export const teamRows = (members: TeamMember[], invites: PendingInvite[]): TeamRow[] => [
  ...members.map(memberRow),
  ...invites.map(inviteRow),
];

/** "4 people · 2 invites pending", or "4 people" with no invite. */
export function teamHeader(members: TeamMember[], invites: PendingInvite[]): string {
  const people = t("team.people", { count: members.length });
  return invites.length === 0
    ? people
    : t("team.header", { people, invites: t("team.invites", { count: invites.length }) });
}

/** No tech yet and no invite out: the page asks the owner to add their first tech. */
export const needsFirstTech = (members: TeamMember[], invites: PendingInvite[]): boolean =>
  invites.length === 0 && members.every((member) => member.manages);

export type InviteForm = { phone: string; name: string; share: string };
export const EMPTY_INVITE: InviteForm = { phone: "", name: "", share: "" };

export type InviteBody = { phone: string; name: string; techPercent?: number };
export type InviteErrors = Partial<Record<keyof InviteForm, string>>;
export type InviteCheck = { ok: true; invite: InviteBody } | { ok: false; errors: InviteErrors };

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

/** The invite dialog's short reason for a failed send. */
export const inviteErrorText = (code: string): string =>
  t(INVITE_ERRORS[code] ?? "team.invite.failed");

// Access is gone (403, 404): nothing read before may stay on screen.
const GONE = new Set(["forbidden", "permission_denied", "not_found"]);
export const isGone = (code: string | null): boolean => code !== null && GONE.has(code);

export type TeamPageState = PageState | "no_access";

/** One state for the two reads: offline, then any failure, then loading. */
export function teamState(view: {
  businessId: string | null;
  pending: boolean;
  hasData: boolean;
  errorCode: string | null;
  online: boolean;
}): TeamPageState {
  if (view.businessId === null) return "no_access";
  return pageState({
    isPending: view.pending,
    hasData: view.hasData,
    isEmpty: false,
    errorCode: view.errorCode,
    online: view.online,
  });
}

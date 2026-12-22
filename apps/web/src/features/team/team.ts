// The owner web's Team page (B103, design Team & roles, Invite person modal): which business,
// the rows and header words and the page state (the invite form checks are in features/ui). The API decides who is
// on the team and what an invite makes; this only asks and shows.
// Spec: agent-os/specs/2026-12-15-2150-web-team-settings
import {
  type BusinessActions,
  DEFAULT_LOCALE,
  type PendingInvite,
  type TeamMember,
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
    phone: invite.email ?? phoneText(invite.phone),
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

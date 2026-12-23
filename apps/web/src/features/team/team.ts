// The owner web's Team page (B103, B479): which business, the rows of the team and of the waiting
// invites, the header words and the page state (the invite form is in features/ui). The API decides
// who is on the team and what an invite makes; this only asks and shows.
// Spec: agent-os/specs/2026-12-15-2150-web-team-settings
import type { BusinessActions, PendingInvite, TeamMember } from "@jovi/shared";
import { t } from "../../i18n";
import {
  isExpired,
  isRefused,
  type PageState,
  type PillTone,
  pageState,
  phoneText,
  viewAllBusiness,
} from "../ui";

/** The business the page shows: the first by id with team.manage. Display only, the API decides. */
export const teamBusiness = (businesses: BusinessActions): string | null =>
  viewAllBusiness(businesses, "team.manage");

export type TeamRow = {
  key: string;
  name: string;
  phone: string;
  role: string;
  takesJobs: string;
  share: string;
  /** The pill's words. */
  status: string;
  tone: PillTone;
  /** A tech's row opens the member drawer; those who manage have no action. */
  opens: boolean;
};

const percentText = (percent: number): string => t("team.share", { percent });

function memberRow(member: TeamMember): TeamRow {
  const phone = phoneText(member.phone);
  return {
    key: member.userId,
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
    opens: !member.manages,
  };
}

/** Members in API order. */
export const teamRows = (members: TeamMember[]): TeamRow[] => members.map(memberRow);

export type WaitingRow = {
  invite: PendingInvite;
  /** Its phone or email. */
  contact: string;
  share: string;
  /** "WhatsApp", or "Email, expired". */
  sentBy: string;
  /** "7 days left"; null once the link expired. */
  daysLeft: string | null;
};

const WAYS = {
  text: "team.way.text",
  whatsapp: "team.way.whatsapp",
  email: "team.way.email",
} as const;
const DAY_MS = 24 * 60 * 60 * 1000;
/** `useNow` moves once a minute: an invite made since then is not "8 days left". */
const NOW_STEP_MS = 60 * 1000;

/** The invites nobody used yet, in API order (newest first). */
export const waitingRows = (invites: PendingInvite[], now: Date): WaitingRow[] =>
  invites.map((invite) => {
    // An installed phone app says no channel: its owner shared the link.
    const way = t(invite.channel === null ? "team.way.link" : WAYS[invite.channel]);
    const expired = isExpired(invite, now);
    const left = Date.parse(invite.expiresAt) - now.getTime() - NOW_STEP_MS;
    const count = Math.max(1, Math.ceil(left / DAY_MS));
    return {
      invite,
      contact: invite.email ?? phoneText(invite.phone),
      share: percentText(invite.techPercent),
      sentBy: expired ? t("team.waiting.expired", { way }) : way,
      daysLeft: expired ? null : t("team.waiting.days", { count }),
    };
  });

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

/** Access is gone (403, 404): nothing read before may stay on screen. */
export const isGone = (code: string | null): boolean =>
  code !== null && (isRefused(code) || code === "not_found");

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

// The owner web's Team page (B103, B479): which business, the rows of the team and of the waiting
// invites, what each owes, the search and the page state (the invite form is in features/ui). The API decides
// who is on the team and what an invite makes; this only asks and shows.
// Spec: agent-os/specs/2026-12-15-2150-web-team-settings
import {
  type BusinessActions,
  type Cents,
  formatMoney,
  inviteDaysLeft,
  isInviteExpired,
  offDayText,
  offOn,
  type PastMember,
  type PendingInvite,
  type StepColor,
  type TeamMember,
  type TechNow,
  type TimeOff,
} from "@jovi/shared";
import type { DataTableTextProps } from "@jovi/ui/web";
import { t } from "../../i18n";
import { type PageState, pageState, phoneText, viewAllBusiness } from "../ui";

/** The business the page shows: the first by id with team.manage. Display only, the API decides. */
export const teamBusiness = (businesses: BusinessActions): string | null =>
  viewAllBusiness(businesses, "team.manage");

/** `under`: how late, or until when they are off. */
export type NowWords = { words: string; color?: StepColor; under?: string };

export type TeamRow = {
  key: string;
  name: string;
  /** The line under the name: the phone, for those who manage after their role. null: none. */
  under: string | null;
  share: string;
  /** "Off" or "Disabled"; null for a tech who works, as almost all do. */
  status: string | null;
  /** "through Dec 28" for a tech who is off today (B624). */
  offThrough: string | null;
  /** Where they are, in the color of its step (B915, B958); null: not read, or the look of today. */
  now: NowWords | null;
  active: boolean;
  /** A tech's row opens the member drawer; those who manage have no action. */
  opens: boolean;
};

const percentText = (percent: number): string => t("team.share", { percent });

/** An owner's job has no split (B641), whatever percent is set; others who manage have no share. */
function shareText(member: TeamMember): string {
  if (member.roleKey === "owner") return t("team.noSplit");
  if (member.manages) return t("team.noShare");
  return member.techPercent === null
    ? t("team.shareDefault", { percent: member.percentInUse })
    : percentText(member.techPercent);
}

function underName(member: TeamMember, phone: string): string | null {
  // A nameless member shows by phone once, in the name's place.
  const shown = member.name === null ? "" : phone;
  if (!member.manages) return shown || null;
  return shown ? t("team.rolePhone", { role: member.roleName, phone: shown }) : member.roleName;
}

type DaysOff = { timeOff: TimeOff[] | undefined; today: string | null } | undefined;

type TechsNow = ReadonlyMap<string, TechNow> | null;

/** Said once, in one cell: where they are, and under it only what that leaves out. */
function nowWords(now: TechNow | undefined, off: { lastDay: string } | null): NowWords | null {
  if (!now) return null;
  const isLate = now.step?.color === "late";
  if (off && !isLate) {
    const through = t("team.status.offThrough", { day: offDayText(off.lastDay) });
    return now.saysOff ? { words: now.line } : { words: now.line, under: through };
  }
  if (isLate && now.step) return { words: now.line, color: "late", under: now.step.words };
  // No job ahead and not off: free.
  const color = now.step?.color ?? (now.saysOff ? undefined : "done");
  return color ? { words: now.line, color } : { words: now.line };
}

function memberRow(member: TeamMember, daysOff: DaysOff, techsNow: TechsNow): TeamRow {
  const { timeOff = [], today = null } = daysOff ?? {};
  const off = member.active && today !== null ? offOn(timeOff, member.userId, today) : null;
  const phone = phoneText(member.phone);
  return {
    key: member.userId,
    // A person who never gave a name shows by phone.
    name: member.name ?? phone,
    under: underName(member, phone),
    share: shareText(member),
    status: off ? t("team.status.off") : member.active ? null : t("team.status.disabled"),
    now: nowWords(member.active ? techsNow?.get(member.userId) : undefined, off),
    offThrough: off ? t("team.status.offThrough", { day: offDayText(off.lastDay) }) : null,
    active: member.active,
    opens: !member.manages,
  };
}

/** Members in API order. */
export const teamRows = (
  members: TeamMember[],
  daysOff?: DaysOff,
  techsNow: TechsNow = null,
): TeamRow[] => members.map((member) => memberRow(member, daysOff, techsNow));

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

/** The invites nobody used yet, in API order (newest first). */
export const waitingRows = (invites: PendingInvite[], now: Date): WaitingRow[] =>
  invites.map((invite) => {
    // An installed phone app says no channel: its owner shared the link.
    const way = t(invite.channel === null ? "team.way.link" : WAYS[invite.channel]);
    const expired = isInviteExpired(invite, now);
    return {
      invite,
      contact: invite.email ?? phoneText(invite.phone),
      share: percentText(invite.techPercent),
      sentBy: expired ? t("team.waiting.expired", { way }) : way,
      daysLeft: expired ? null : t("team.waiting.days", { count: inviteDaysLeft(invite, now) }),
    };
  });

/** Every tech's balance, asked on its own. null: not theirs to see, so nothing was asked. */
export type BalancesView =
  | { state: "loading" }
  | { state: "failed"; onRetry: () => void }
  | { state: "ready"; byTech: ReadonlyMap<string, number> }
  | null;

/** A member's balance: below 0 they owe the business. A tech the API leaves out has no entries. */
export const balanceOf = (byTech: ReadonlyMap<string, number>, userId: string): number =>
  byTech.get(userId) ?? 0;

/** The Balance cell: "$412.45" over "Owes you" or "You owe", or "Settled". null while it loads. */
export function owesText(
  balances: NonNullable<BalancesView>,
  row: Pick<TeamRow, "key" | "opens">,
): DataTableTextProps | null {
  if (balances.state === "loading") return null;
  if (balances.state === "failed" || (!row.opens && !balances.byTech.has(row.key))) {
    return { top: t("team.noShare") };
  }
  const cents = balanceOf(balances.byTech, row.key);
  if (cents === 0) return { top: t("team.settled") };
  return {
    top: formatMoney(Math.abs(cents) as Cents),
    bottom: t(cents > 0 ? "team.youOwe" : "team.owesYou"),
  };
}

type Lists = { members: TeamMember[]; invites: PendingInvite[]; past: PastMember[] };

/** The lists with only who matches the text: part of a name, an email or a phone's digits. */
export function searchTeam(text: string, { members, invites, past }: Lists): Lists {
  const wanted = text.trim().toLowerCase();
  if (wanted === "") return { members, invites, past };
  // "(512) 555-01" too, but not the 2 of "Dani 2".
  const digits = /^[\d\s()+.-]+$/.test(wanted) ? wanted.replace(/\D/g, "") : "";
  const has = (phone: string | null, ...words: (string | null)[]) =>
    words.some((one) => one?.toLowerCase().includes(wanted)) ||
    (digits !== "" && phone !== null && phone.includes(digits));
  return {
    members: members.filter((one) => has(one.phone, one.name, one.loginEmail)),
    invites: invites.filter((one) => has(one.phone, one.name, one.email)),
    past: past.filter((one) => has(one.phone, one.name)),
  };
}

/** "3 techs", or "1 of 3 techs" while searching. Those who manage don't count. */
export function techCount(all: TeamMember[], shown: TeamMember[], search: string): string {
  const [count, found] = [all, shown].map((list) => list.filter((one) => !one.manages).length);
  return search.trim() === ""
    ? t("team.techs", { count: count ?? 0 })
    : t("team.techsFound", { count: count ?? 0, shown: found ?? 0 });
}

/** No tech yet and no invite out: the page asks the owner to add their first tech. */
export const needsFirstTech = (members: TeamMember[], invites: PendingInvite[]): boolean =>
  invites.length === 0 && members.every((member) => member.manages);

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

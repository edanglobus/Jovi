// Team, opened from Business settings (B480, design/v4/invite-tech/phone-team.png): the reads, and what the
// page shows: who is waiting to join, then the techs. The API decides; this asks and words it.
// Spec: agent-os/specs/2026-12-23-1434-phone-team-invites
import {
  type ApiClient,
  type ApiResult,
  type BusinessActions,
  getBusinessSplit,
  inviteDaysLeft,
  isInviteExpired,
  listInvites,
  listMembers,
  listMyBusinesses,
  offOn,
  type PendingInvite,
  type Refused,
  refusedOf,
  type TeamMember,
  type TimeOff,
  usPhoneText,
  valueOrThrow,
} from "@jovi/shared";
import { queryOptions } from "@tanstack/react-query";
import { t } from "../../i18n";
import { offThroughText } from "../time-off";

type Call = ApiClient["call"];

/** Who may see the team and invite (product-spec 8.6). Display only: the API checks each call. */
export const canManageTeam = (businessId: string, businesses: BusinessActions): boolean =>
  businesses[businessId]?.includes("team.manage") ?? false;

/** "3 techs": who works now, without who manages. Null when there is none. */
export function techCount(members: readonly TeamMember[]): string | null {
  const count = members.filter((member) => member.active && !member.manages).length;
  return count === 0 ? null : t("team.techs", { count });
}

/** One key per business: every change of an invite reads it again. */
export const teamKey = (businessId: string) => ["team", businessId] as const;

const inviteFactsKey = (businessId: string) => ["inviteFacts", businessId] as const;

/** Every read Team holds of a business: Business settings refuses them or asks them again. */
export const teamKeys = (businessId: string) =>
  [teamKey(businessId), inviteFactsKey(businessId)] as const;

export interface TeamRead {
  members: TeamMember[];
  invites: PendingInvite[];
  /** Null when only the name can't be read. */
  businessName: string | null;
}

const readBusinessName = (call: Call, businessId: string): Promise<string | null> =>
  call(listMyBusinesses, {}).then((mine) =>
    mine.ok ? (mine.value.businesses.find(({ id }) => id === businessId)?.name ?? null) : null,
  );

const refusedIn = (answers: ApiResult<unknown>[]): Refused | null =>
  answers.map(refusedOf).find((refused) => refused !== null) ?? null;

export const teamReadOptions = (options: {
  call: Call;
  businessId: string;
  canOpen: boolean;
  /** Off in the back, so coming to the front reads again. */
  isFront: boolean;
}) => {
  const { call, businessId, canOpen, isFront } = options;
  return queryOptions({
    queryKey: teamKey(businessId),
    enabled: canOpen && isFront,
    queryFn: (): Promise<TeamRead | Refused> => {
      const query = { businessId };
      return Promise.all([
        call(listMembers, { query }),
        call(listInvites, { query }),
        readBusinessName(call, businessId),
      ]).then(
        ([members, invites, businessName]) =>
          refusedIn([members, invites]) ?? {
            members: valueOrThrow(members).members,
            invites: valueOrThrow(invites).invites,
            businessName,
          },
      );
    },
    retry: 1,
    // Who joined changes at any time, and names and phones leave memory with the page.
    staleTime: 0,
    gcTime: 0,
  });
};

/** What the invite form shows besides what is typed; each is null when no answer came. */
export const inviteFactsOptions = (options: {
  call: Call;
  businessId: string;
  canOpen: boolean;
}) => {
  const { call, businessId, canOpen } = options;
  return queryOptions({
    queryKey: inviteFactsKey(businessId),
    enabled: canOpen,
    queryFn: () =>
      Promise.all([
        readBusinessName(call, businessId),
        call(getBusinessSplit, { params: { businessId } }),
      ]).then(
        ([businessName, split]) =>
          refusedIn([split]) ?? {
            businessName,
            defaultPercent: split.ok ? split.value.split.defaultTechPercent : null,
          },
      ),
    staleTime: 0,
  });
};

/** "512-555-0163": no +1. */
export const phoneText = (phone: string | null): string =>
  phone === null ? "" : usPhoneText(phone);

export const inviteHref = (businessId: string, inviteId?: string) => {
  const form = `/team/invite/${businessId}` as const;
  return inviteId === undefined ? form : (`${form}?inviteId=${inviteId}` as const);
};

function waitingRow(invite: PendingInvite, businessId: string, now: Date) {
  const { id, name } = invite;
  const isExpired = isInviteExpired(invite, now);
  // An older app says no channel: its owner shared the link.
  const way = t(`team.waiting.${invite.channel ?? "link"}`);
  const left = isExpired
    ? t("team.waiting.expired")
    : t("team.waiting.days", { count: inviteDaysLeft(invite, now) });
  return {
    id,
    name,
    line: t("team.waiting.line", { way, left }),
    tone: isExpired ? ("warning" as const) : ("neutral" as const),
    again: isExpired ? t("team.waiting.again") : null,
    /** What a screen reader says for Send again. */
    spoken: t("team.waiting.againFor", { name }),
    href: inviteHref(businessId, id),
  };
}

export const techHref = (businessId: string, userId: string) =>
  `/team/tech/${userId}?businessId=${businessId}` as const;

/** The name, else the phone. */
export const memberName = (member: TeamMember): string =>
  member.name ?? (phoneText(member.phone) || t("team.noName"));

/** Who is off, and the business's today; without them nobody shows as off. */
export type DaysOff = { timeOff: readonly TimeOff[] | undefined; today: string | null };

function techRow(member: TeamMember, businessId: string, { timeOff = [], today }: DaysOff) {
  const off = member.active && today !== null ? offOn(timeOff, member.userId, today) : null;
  const phone = phoneText(member.phone) || null;
  // With no name the phone is the title already.
  const line = member.name === null ? null : phone;
  const offLine = line === null ? t("team.off") : t("team.offLine", { phone: line });
  return {
    id: member.userId,
    /** For the initials; a phone has none. */
    avatar: member.name,
    name: memberName(member),
    line: off ? offThroughText(off.lastDay) : member.active ? line : offLine,
    href: techHref(businessId, member.userId),
    percent: t("team.percent", { percent: member.percentInUse }),
    /** Turned on, and not off today: Today knows where they are. */
    isOn: member.active && !off,
  };
}

export type WaitingRow = ReturnType<typeof waitingRow>;
export type TechRow = ReturnType<typeof techRow>;

/** One read as the screens see it. */
export interface Read {
  data: TeamRead | Refused | undefined;
  errorCode: string | null;
  isPending: boolean;
}

const refusedView = () => ({ kind: "refused" as const, text: t("team.refused") });
const failedView = () => ({
  kind: "failed" as const,
  text: t("team.failed"),
  retry: t("team.retry"),
});

/** A failed read again keeps the last one, with a line. */
function staleLine(errorCode: string | null): string | null {
  if (errorCode === null) return null;
  return t(errorCode === "service_unavailable" ? "team.offline" : "team.stale");
}

function readyView(data: TeamRead, businessId: string, now: Date, daysOff: DaysOff) {
  const { members, invites, businessName } = data;
  const techs = members.filter((member) => !member.manages);
  const working = techs.filter((tech) => tech.active).length;
  const count = working > 0 ? t("team.techs", { count: working }) : null;
  const isEmpty = techs.length === 0 && invites.length === 0;
  const form = inviteHref(businessId);
  return {
    /** Only how many: the page behind has the business's name. */
    count,
    invites,
    subtitle: [businessName, count].filter(Boolean).join(" · "),
    /** The button at the top; an empty team has its own. */
    invite: isEmpty ? null : { label: t("team.invite"), href: form },
    waiting:
      invites.length === 0
        ? null
        : {
            title: t("team.waiting"),
            rows: invites.map((invite) => waitingRow(invite, businessId, now)),
          },
    techs:
      techs.length === 0
        ? null
        : {
            title: t("team.list"),
            share: t("team.share"),
            rows: techs.map((tech) => techRow(tech, businessId, daysOff)),
          },
    empty: isEmpty
      ? { line: t("team.empty"), action: { label: t("team.invite.title"), href: form } }
      : null,
  };
}

const NOBODY_OFF: DaysOff = { timeOff: undefined, today: null };

export function teamView(options: {
  read: Read;
  now: Date;
  canOpen: boolean;
  businessId: string;
  daysOff?: DaysOff;
}) {
  const { read, now, canOpen, businessId, daysOff = NOBODY_OFF } = options;
  if (!canOpen || (read.data && "refused" in read.data)) return refusedView();
  if (read.data) {
    return {
      kind: "ready" as const,
      offline: staleLine(read.errorCode),
      ...readyView(read.data, businessId, now, daysOff),
    };
  }
  if (read.isPending) return { kind: "loading" as const, text: t("team.loading") };
  return failedView();
}

export type TeamView = ReturnType<typeof teamView>;

/** The waiting invite the address names. */
export function openedInvite(read: Read, inviteId: string) {
  if (read.data) {
    if ("refused" in read.data) return refusedView();
    const invite = read.data.invites.find(({ id }) => id === inviteId);
    return invite
      ? { kind: "found" as const, invite }
      : { kind: "gone" as const, text: t("team.invite.gone") };
  }
  if (read.isPending) return { kind: "loading" as const, text: t("team.invite.loading") };
  return failedView();
}

/** The person the address names, for their page. */
export function openedMember(read: Read, userId: string) {
  if (read.data) {
    if ("refused" in read.data) return refusedView();
    const member = read.data.members.find((one) => one.userId === userId);
    return member
      ? { kind: "found" as const, member }
      : { kind: "gone" as const, text: t("team.tech.gone") };
  }
  if (read.isPending) return { kind: "loading" as const, text: t("team.loading") };
  return failedView();
}

/**
 * The invite an open sheet holds on to: after a new link or a cancel the list has no such id
 * anymore, and the sheet still has its own answer to show. A refusal takes it away.
 */
export function keepOpened(
  held: PendingInvite | null,
  opened: ReturnType<typeof openedInvite>,
): PendingInvite | null {
  if (opened.kind === "refused") return null;
  return held ?? (opened.kind === "found" ? opened.invite : null);
}

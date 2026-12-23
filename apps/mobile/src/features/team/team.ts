// Team under Me (B480, design/v4/invite-tech/phone-team.png): the Me row, the reads, and what the
// page shows: who is waiting to join, then the techs. The API decides; this asks and words it.
// Spec: agent-os/specs/2026-12-23-1434-phone-team-invites
import {
  type ApiClient,
  type BusinessActions,
  codeOf,
  formatUsPhone,
  getBusinessSplit,
  inviteDaysLeft,
  isGoneCode,
  isInviteExpired,
  listInvites,
  listMembers,
  listMyBusinesses,
  type PendingInvite,
  type PhoneE164,
  type TeamMember,
  valueOrThrow,
} from "@jovi/shared";
import { queryOptions } from "@tanstack/react-query";
import { t } from "../../i18n";

type Call = ApiClient["call"];

/** Who may see the team and invite (product-spec 8.6). Display only: the API checks each call. */
export const canManageTeam = (businessId: string, businesses: BusinessActions): boolean =>
  businesses[businessId]?.includes("team.manage") ?? false;

/** Me's Team row: the first business, by id, the person manages the team of. */
export function teamEntry(
  businesses: BusinessActions,
): { label: string; href: `/team/${string}` } | null {
  const [businessId] = Object.keys(businesses)
    .filter((id) => canManageTeam(id, businesses))
    .sort();
  return businessId === undefined ? null : { label: t("team.title"), href: `/team/${businessId}` };
}

/** One key per business: every change of an invite reads it again. */
export const teamKey = (businessId: string) => ["team", businessId] as const;

export interface TeamRead {
  members: TeamMember[];
  invites: PendingInvite[];
  /** Null when only the name can't be read. */
  businessName: string | null;
}

async function readBusinessName(call: Call, businessId: string): Promise<string | null> {
  const mine = await call(listMyBusinesses, {});
  if (!mine.ok) return null;
  return mine.value.businesses.find(({ id }) => id === businessId)?.name ?? null;
}

/** The access is gone, or the business is: nothing that was read may stay on screen. */
export const isRefused = (code: string | null): boolean => code === "forbidden" || isGoneCode(code);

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
    queryFn: async (): Promise<TeamRead> => {
      const query = { businessId };
      const [members, invites, businessName] = await Promise.all([
        call(listMembers, { query }),
        call(listInvites, { query }),
        readBusinessName(call, businessId),
      ]);
      return {
        members: valueOrThrow(members).members,
        invites: valueOrThrow(invites).invites,
        businessName,
      };
    },
    retry: (failedBefore, error) => failedBefore < 1 && !isRefused(codeOf(error)),
    // Who joined changes at any time, and names and phones leave memory with the page.
    staleTime: 0,
    gcTime: 0,
  });
};

/** What the invite form shows besides what is typed; each is null when it can't be read. */
export const inviteFactsOptions = (options: {
  call: Call;
  businessId: string;
  canOpen: boolean;
}) => {
  const { call, businessId, canOpen } = options;
  return queryOptions({
    queryKey: ["inviteFacts", businessId],
    enabled: canOpen,
    queryFn: async () => {
      const [businessName, split] = await Promise.all([
        readBusinessName(call, businessId),
        call(getBusinessSplit, { params: { businessId } }),
      ]);
      return {
        businessName,
        defaultPercent: split.ok ? split.value.split.defaultTechPercent : null,
      };
    },
    staleTime: 0,
  });
};

/** "(512) 555-0163": no +1. */
export const phoneText = (phone: string | null): string =>
  phone === null ? "" : formatUsPhone(phone as PhoneE164).replace(/^\+1 /, "");

export const inviteHref = (businessId: string, inviteId?: string) => {
  const form = `/team/invite/${businessId}` as const;
  return inviteId === undefined ? form : (`${form}?inviteId=${inviteId}` as const);
};

const SENT_BY = {
  text: "team.waiting.text",
  whatsapp: "team.waiting.whatsapp",
  email: "team.waiting.email",
  link: "team.waiting.link",
} as const;

function waitingRow(invite: PendingInvite, businessId: string, now: Date) {
  const { id, name } = invite;
  const isExpired = isInviteExpired(invite, now);
  // An older app says no channel: its owner shared the link.
  const way = t(SENT_BY[invite.channel ?? "link"]);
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

function techRow(member: TeamMember) {
  const phone = phoneText(member.phone);
  // With no name the phone is the title already.
  const line = member.name === null ? null : phone;
  const offLine = line === null ? t("team.off") : t("team.offLine", { phone });
  return {
    id: member.userId,
    /** For the initials; a phone has none. */
    avatar: member.name,
    name: member.name ?? phone,
    line: member.active ? line : offLine,
    percent: t("team.percent", { percent: member.percentInUse }),
  };
}

export type WaitingRow = ReturnType<typeof waitingRow>;
export type TechRow = ReturnType<typeof techRow>;

/** One read as the screens see it. */
export interface Read {
  data: TeamRead | undefined;
  errorCode: string | null;
  isPending: boolean;
}

export const refusedView = () => ({ kind: "refused" as const, text: t("team.refused") });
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

function readyView(data: TeamRead, businessId: string, now: Date) {
  const { members, invites, businessName } = data;
  const techs = members.filter((member) => !member.manages);
  const working = techs.filter((tech) => tech.active).length;
  const count = working > 0 ? t("team.techs", { count: working }) : null;
  const isEmpty = techs.length === 0 && invites.length === 0;
  const form = inviteHref(businessId);
  return {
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
    techs: techs.length === 0 ? null : { title: t("team.list"), rows: techs.map(techRow) },
    empty: isEmpty
      ? { line: t("team.empty"), action: { label: t("team.invite.title"), href: form } }
      : null,
  };
}

export function teamView(options: { read: Read; now: Date; canOpen: boolean; businessId: string }) {
  const { read, now, canOpen, businessId } = options;
  if (!canOpen || isRefused(read.errorCode)) return refusedView();
  if (read.data) {
    return {
      kind: "ready" as const,
      offline: staleLine(read.errorCode),
      ...readyView(read.data, businessId, now),
    };
  }
  if (read.isPending) return { kind: "loading" as const, text: t("team.loading") };
  return failedView();
}

export type TeamView = ReturnType<typeof teamView>;

/** The waiting invite the address names. */
export function openedInvite(read: Read, inviteId: string) {
  if (isRefused(read.errorCode)) return refusedView();
  if (read.data) {
    const invite = read.data.invites.find(({ id }) => id === inviteId);
    return invite
      ? { kind: "found" as const, invite }
      : { kind: "gone" as const, text: t("team.invite.gone") };
  }
  if (read.isPending) return { kind: "loading" as const, text: t("team.invite.loading") };
  return failedView();
}

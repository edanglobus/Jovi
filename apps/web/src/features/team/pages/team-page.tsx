// `/team`: the owner's waiting invites and members, Invite a tech in a side panel (B479), a
// tech's drawer: share, turn off, turn back on, and Past members with Erase (B305). The API decides who is on the team.
import {
  businessClock,
  type PastMember,
  type PendingInvite,
  type TeamMember,
  type TechNow,
} from "@jovi/shared";
import { Button, DRAWER_ROOM, EmptyRow, EmptyState } from "@jovi/ui/web";
import { type ReactNode, useMemo } from "react";
import { t } from "../../../i18n";
import { objects } from "../../brand";
import { JobPanel, LateAssigns } from "../../jobs";
import { useIsNewLook } from "../../new-look";
import {
  Banner,
  ErrorState,
  LoadingState,
  OfflineBanner,
  PageHeader,
  PageSearch,
  phoneText,
  useBusinessDay,
  useNow,
  useTimeOff,
} from "../../ui";
import { InviteDrawer } from "../components/InviteDrawer";
import { MemberDrawer } from "../components/MemberDrawer";
import { PastMembers } from "../components/PastMembers";
import { TeamTable } from "../components/TeamTable";
import type { CareProps, TimeOffRead } from "../components/TechCare";
import { WaitingTable } from "../components/WaitingTable";
import { useCareDrafts } from "../hooks/use-care-drafts";
import { type MemberView, useMember } from "../hooks/use-member";
import { type PastMembersView, usePastMembers } from "../hooks/use-past-members";
import { useTeam } from "../hooks/use-team";
import { type TeamInvitesView, useTeamInvites } from "../hooks/use-team-invites";
import { useBalances } from "../hooks/use-tech-facts";
import { useTechsNow } from "../hooks/use-techs-now";
import {
  type BalancesView,
  needsFirstTech,
  searchTeam,
  type TeamPageState,
  teamRows,
  techCount,
} from "../team";

const NO_ONE: PastMember[] = [];

type PanelProps = {
  state: TeamPageState;
  /** Undefined unless the rows may show (ready, or held while offline). */
  members: TeamMember[] | undefined;
  invites: PendingInvite[] | undefined;
  /** Turns a waiting invite expired while the page is open. */
  now: Date;
  invite: TeamInvitesView;
  member: MemberView;
  /** Shown only with at least one row and a time zone to date them; left out: no section. */
  /** The team's days off; null or left out: none show. */
  daysOff?: TimeOffRead | null;
  businessId?: string | null;
  /** What was typed about a tech and not saved; left out: no notes and days off in the panel. */
  care?: ReturnType<typeof useCareDrafts>;
  past?: { members: PastMember[]; timeZone: string; view: PastMembersView };
  balances: BalancesView;
  isNewLook?: boolean;
  /** Where each tech is now, in the new look; null or left out: the rows keep their phones. */
  techsNow?: ReadonlyMap<string, TechNow> | null;
  search: string;
  onSearch: (text: string) => void;
  onRetry: () => void;
  /** An erase that failed after its confirm was gone; left out: nothing to say. */
  eraseFailed?: string | null;
  onEraseFailedRead?: () => void;
};

/** Where the first tech will be (design/v4/empty-states/web-team.png). */
function FirstTech({ onInvite }: { onInvite: () => void }) {
  return (
    <EmptyRow icon="user" title={t("team.first")} body={t("team.firstBody")}>
      <Button variant="secondary" size="sm" icon="plus" onClick={onInvite}>
        {t("team.inviteTech")}
      </Button>
    </EmptyRow>
  );
}

/** Under the team in the new look: where the first tech will be, then the invites that wait. */
function UnderTeam({
  isFirst,
  onInvite,
  children,
}: {
  isFirst: boolean;
  onInvite: () => void;
  children: ReactNode;
}) {
  if (!isFirst) return children;
  return (
    <>
      <EmptyState title={t("team.first")} body={t("team.firstBody")} object={objects.team}>
        <Button icon="plus" onClick={onInvite}>
          {t("team.inviteTech")}
        </Button>
      </EmptyState>
      {children}
    </>
  );
}

function NoMatch({ q, onClear }: { q: string; onClear: () => void }) {
  return (
    <EmptyState
      icon="search"
      title={t("team.noMatch", { q })}
      body={t("team.noMatchBody")}
      object={objects.search}
    >
      <Button variant="secondary" size="sm" onClick={onClear}>
        {t("ui.clearSearch")}
      </Button>
    </EmptyState>
  );
}

type Lists = { members: TeamMember[]; invites: PendingInvite[] };

/** The lists, each only with who matches the search; one with no match is not drawn. */
function Lists({ members, invites, ...props }: Omit<PanelProps, keyof Lists> & Lists) {
  const { search, now, invite, member, past, balances, daysOff } = props;
  const { isNewLook = false } = props;
  const pastMembers = past?.members ?? NO_ONE;
  const found = useMemo(
    () => searchTeam(search, { members, invites, past: pastMembers }),
    [search, members, invites, pastMembers],
  );
  const isFirst = needsFirstTech(members, invites);
  // The first day is about the first tech, not about where the owner is.
  const techsNow = isFirst ? null : (props.techsNow ?? null);
  const rows = useMemo(
    () => teamRows(found.members, daysOff ?? undefined, techsNow),
    [found.members, daysOff, techsNow],
  );
  if (rows.length + found.invites.length + found.past.length === 0) {
    return <NoMatch q={search.trim()} onClear={() => props.onSearch("")} />;
  }
  const waiting =
    found.invites.length > 0 ? (
      <WaitingTable
        invites={found.invites}
        now={now}
        openId={invite.open?.invite?.id}
        isNewLook={isNewLook}
        onOpen={invite.onOpen}
      />
    ) : null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-xl)" }}>
      {isNewLook ? null : waiting}
      {rows.length > 0 ? (
        <TeamTable
          rows={rows}
          {...(isFirst && !isNewLook
            ? { next: <FirstTech onInvite={invite.onNew} /> }
            : !isFirst && { note: techCount(members, found.members, search) })}
          balances={balances}
          openId={member.member?.userId}
          onOpen={member.onOpen}
          isLive={techsNow !== null}
        />
      ) : null}
      {isNewLook ? (
        <UnderTeam isFirst={isFirst} onInvite={invite.onNew}>
          {waiting}
        </UnderTeam>
      ) : null}
      {past && found.past.length > 0 ? (
        <PastMembers members={found.past} timeZone={past.timeZone} view={past.view} />
      ) : null}
    </div>
  );
}

function Body(props: PanelProps) {
  const { state, members, invites, onRetry } = props;
  if (state === "loading") return <LoadingState label={t("team.loading")} />;
  if (!members || !invites) {
    if (state === "offline") return <OfflineBanner onRetry={onRetry} />;
    return (
      <ErrorState
        isPage
        title={t("team.error")}
        body={t("team.errorBody")}
        onRetry={onRetry}
        retryVariant="secondary"
      />
    );
  }
  return (
    <>
      {state === "offline" ? <OfflineBanner onRetry={onRetry} /> : null}
      <Lists {...props} members={members} invites={invites} />
    </>
  );
}

/** The open tech, or a job of theirs in the same place (B469). */
function Panel({
  view,
  care,
  isNewLook,
}: {
  view: MemberView;
  care: CareProps | null;
  isNewLook: boolean;
}) {
  const { member, openJobId, facts } = view;
  if (!member || openJobId === null || facts.timeZone === null) {
    return <MemberDrawer view={view} care={care} isNewLook={isNewLook} />;
  }
  return (
    <JobPanel
      view={view.job}
      timeZone={facts.timeZone}
      back={{ label: member.name ?? phoneText(member.phone), onBack: view.onLeaveJob }}
      returnTo={view.returnTo}
      onClose={view.onClose}
    />
  );
}

/** The Team page without hooks (data and state come in), so it renders in node tests. */
export function TeamPanel(props: PanelProps) {
  if (props.state === "no_access") {
    return (
      <>
        <PageHeader title={t("team.title")} subtitle={t("team.subtitle")} />
        <EmptyState icon="user" title={t("team.noAccess")} body={t("team.noAccessBody")} />
      </>
    );
  }
  const { member, daysOff = null, businessId } = props;
  const care =
    member.member && props.care && businessId
      ? { businessId, member: member.member, read: daysOff, ...props.care }
      : null;
  const isOpen = member.member !== null;
  return (
    <>
      {/* Its own layer, so the banners stay under an open panel, which keeps its room free. */}
      <div className={isOpen ? DRAWER_ROOM : undefined} style={{ isolation: "isolate" }}>
        <LateAssigns late={member.job.late} />
        <PageHeader
          title={t("team.title")}
          subtitle={t("team.subtitle")}
          tools={
            <PageSearch value={props.search} label={t("team.search")} onChange={props.onSearch} />
          }
          actions={
            <Button
              // In the new look New job beside it is the blue one.
              variant={props.isNewLook ? "secondary" : "primary"}
              icon="plus"
              onClick={props.invite.onNew}
            >
              {t("team.inviteTech")}
            </Button>
          }
        />
        {props.eraseFailed ? (
          <Banner
            type="error"
            title={t("team.erase.title")}
            body={props.eraseFailed}
            action={{ label: t("ui.close"), onPress: () => props.onEraseFailedRead?.() }}
          />
        ) : null}
        <Body {...props} />
      </div>
      <Panel view={member} care={care} isNewLook={props.isNewLook ?? false} />
      {props.invite.open ? <InviteDrawer open={props.invite.open} view={props.invite} /> : null}
    </>
  );
}

/**
 * `/team`: waiting invites, then members; invite a tech by text, WhatsApp or email; change a tech (F18);
 * past members and their erase (B305).
 */
export function TeamPage() {
  const team = useTeam();
  const invite = useTeamInvites(team.businessId, team.isRefused, team.onLost);
  const now = useNow();
  const balances = useBalances(team.businessId, team.actions);
  const member = useMember(
    team.businessId,
    team.members,
    team.actions,
    balances,
    team.onLost,
    team.onEraseFailed,
    team.onErased,
  );
  const pastView = usePastMembers(
    team.businessId,
    team.isRefused,
    team.onLost,
    team.onEraseFailed,
    team.onErased,
  );
  const pastMembers = team.pastMembers ?? NO_ONE;
  // Dates in the business zone; if it can't load, the browser's.
  const zone = useBusinessDay(team.businessId);
  const timeZone =
    zone.timeZone ??
    (zone.zone === "failed" ? Intl.DateTimeFormat().resolvedOptions().timeZone : null);
  const today = zone.timeZone === null ? null : businessClock(now, zone.timeZone).day;
  const canSeeOff = team.actions.includes("job.view_all");
  const off = useTimeOff({ businessId: canSeeOff ? team.businessId : null, from: today });
  // Without the zone no day can be asked for.
  const isZoneFailed = zone.zone === "failed";
  const isOffFailed = isZoneFailed || off.isFailed;
  const readOffAgain = isZoneFailed ? zone.retry : off.retry;
  const daysOff: TimeOffRead | null = canSeeOff
    ? {
        timeOff: off.timeOff,
        isFailed: isOffFailed,
        retry: readOffAgain,
        today,
        timeZone: zone.timeZone,
      }
    : null;
  const isNewLook = useIsNewLook();
  const techsNow = useTechsNow(isNewLook && canSeeOff ? team.businessId : null, now);
  const care = useCareDrafts({
    businessId: team.businessId,
    isRefused: team.isRefused,
    onLost: () => {
      member.onClose();
      team.onLost();
    },
  });
  return (
    <TeamPanel
      businessId={team.businessId}
      daysOff={daysOff}
      care={care}
      state={team.state}
      members={team.members}
      invites={team.invites}
      now={now}
      invite={invite}
      member={member}
      past={timeZone === null ? undefined : { members: pastMembers, timeZone, view: pastView }}
      balances={balances}
      isNewLook={isNewLook}
      techsNow={techsNow}
      search={team.search}
      onSearch={team.onSearch}
      onRetry={team.onRetry}
      eraseFailed={team.eraseFailed}
      onEraseFailedRead={team.onEraseFailedRead}
    />
  );
}

// `/team`: the owner's waiting invites and members, Invite a tech in a side panel (B479), a
// tech's drawer: share, turn off, turn back on, and Past members with Erase (B305). The API decides who is on the team.
import type { PastMember, PendingInvite, TeamMember } from "@jovi/shared";
import { Button, DRAWER_ROOM, EmptyRow, EmptyState } from "@jovi/ui/web";
import { useMemo } from "react";
import { t } from "../../../i18n";
import { JobPanel, LateAssigns } from "../../jobs";
import {
  ErrorState,
  LoadingState,
  OfflineBanner,
  PageHeader,
  PageSearch,
  phoneText,
  useBusinessDay,
  useNow,
} from "../../ui";
import { InviteDrawer } from "../components/InviteDrawer";
import { MemberDrawer } from "../components/MemberDrawer";
import { PastMembers } from "../components/PastMembers";
import { TeamTable } from "../components/TeamTable";
import { WaitingTable } from "../components/WaitingTable";
import { type MemberView, useMember } from "../hooks/use-member";
import { type PastMembersView, usePastMembers } from "../hooks/use-past-members";
import { useTeam } from "../hooks/use-team";
import { type TeamInvitesView, useTeamInvites } from "../hooks/use-team-invites";
import { useBalances } from "../hooks/use-tech-facts";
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
  past?: { members: PastMember[]; timeZone: string; view: PastMembersView };
  balances: BalancesView;
  search: string;
  onSearch: (text: string) => void;
  onRetry: () => void;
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

type Lists = { members: TeamMember[]; invites: PendingInvite[] };

/** The lists, each only with who matches the search; one with no match is not drawn. */
function Lists({ members, invites, ...props }: Omit<PanelProps, keyof Lists> & Lists) {
  const { search, now, invite, member, past, balances } = props;
  const pastMembers = past?.members ?? NO_ONE;
  const found = useMemo(
    () => searchTeam(search, { members, invites, past: pastMembers }),
    [search, members, invites, pastMembers],
  );
  const rows = useMemo(() => teamRows(found.members), [found.members]);
  const isFirst = needsFirstTech(members, invites);
  if (rows.length + found.invites.length + found.past.length === 0) {
    return (
      <EmptyState
        icon="search"
        title={t("team.noMatch", { q: search.trim() })}
        body={t("team.noMatchBody")}
      >
        <Button variant="secondary" size="sm" onClick={() => props.onSearch("")}>
          {t("ui.clearSearch")}
        </Button>
      </EmptyState>
    );
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-xl)" }}>
      {found.invites.length > 0 ? (
        <WaitingTable
          invites={found.invites}
          now={now}
          openId={invite.open?.invite?.id}
          onOpen={invite.onOpen}
        />
      ) : null}
      {rows.length > 0 ? (
        <TeamTable
          rows={rows}
          {...(isFirst
            ? { next: <FirstTech onInvite={invite.onNew} /> }
            : { note: techCount(members, found.members, search) })}
          balances={balances}
          openId={member.member?.userId}
          onOpen={member.onOpen}
        />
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
    return <ErrorState title={t("team.error")} body={t("team.errorBody")} onRetry={onRetry} />;
  }
  return (
    <>
      {state === "offline" ? <OfflineBanner onRetry={onRetry} /> : null}
      <Lists {...props} members={members} invites={invites} />
    </>
  );
}

/** The open tech, or a job of theirs in the same place (B469). */
function Panel({ view }: { view: MemberView }) {
  const { member, openJobId, facts } = view;
  if (!member || openJobId === null || facts.timeZone === null) return <MemberDrawer view={view} />;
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
  const { member } = props;
  const isOpen = member.member !== null;
  return (
    <>
      {/* Its own layer, so the banners stay under an open panel, which keeps its room free. */}
      <div className={isOpen ? DRAWER_ROOM : undefined} style={{ isolation: "isolate" }}>
        <LateAssigns late={member.job.late} />
        <PageHeader
          title={t("team.title")}
          subtitle={t("team.subtitle")}
          actions={
            <Button icon="plus" onClick={props.invite.onNew}>
              {t("team.inviteTech")}
            </Button>
          }
        />
        <PageSearch value={props.search} label={t("team.search")} onChange={props.onSearch} />
        <Body {...props} />
      </div>
      <Panel view={member} />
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
  const member = useMember(team.businessId, team.members, team.actions, balances, team.onLost);
  const pastView = usePastMembers(team.businessId, team.isRefused, team.onLost);
  const pastMembers = team.pastMembers ?? NO_ONE;
  // Dates in the business zone; if it can't load, the browser's.
  const zone = useBusinessDay(pastMembers.length > 0 ? team.businessId : null);
  const timeZone =
    zone.timeZone ??
    (zone.zone === "failed" ? Intl.DateTimeFormat().resolvedOptions().timeZone : null);
  return (
    <TeamPanel
      state={team.state}
      members={team.members}
      invites={team.invites}
      now={now}
      invite={invite}
      member={member}
      past={timeZone === null ? undefined : { members: pastMembers, timeZone, view: pastView }}
      balances={balances}
      search={team.search}
      onSearch={team.onSearch}
      onRetry={team.onRetry}
    />
  );
}

// `/team`: the owner's waiting invites and members, Invite a tech in a side panel (B479), a
// tech's drawer: share, turn off, turn back on, and Past members with Erase (B305). The API decides who is on the team.
import type { PastMember, PendingInvite, TeamMember } from "@jovi/shared";
import { DRAWER_ROOM } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { JobPanel, LateAssigns } from "../../jobs";
import {
  Button,
  EmptyState,
  ErrorState,
  Icon,
  LoadingState,
  OfflineBanner,
  PageHeader,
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
import { needsFirstTech, type TeamPageState, teamHeader, teamRows } from "../team";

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
  onRetry: () => void;
};

function Body(props: PanelProps) {
  const { state, members, invites, now, invite, member, past, onRetry } = props;
  if (state === "loading") return <LoadingState label={t("team.loading")} />;
  if (!members || !invites) {
    if (state === "offline") return <OfflineBanner onRetry={onRetry} />;
    return <ErrorState title={t("team.error")} body={t("team.errorBody")} onRetry={onRetry} />;
  }
  return (
    <>
      {state === "offline" ? <OfflineBanner onRetry={onRetry} /> : null}
      {invites.length > 0 ? (
        <div style={{ marginBlockEnd: "var(--space-xl)" }}>
          <WaitingTable
            invites={invites}
            now={now}
            openId={invite.open?.invite?.id}
            onOpen={invite.onOpen}
          />
        </div>
      ) : null}
      <TeamTable
        rows={teamRows(members)}
        firstTech={needsFirstTech(members, invites)}
        openId={member.member?.userId}
        onOpen={member.onOpen}
      />
      {past && past.members.length > 0 ? (
        <PastMembers members={past.members} timeZone={past.timeZone} view={past.view} />
      ) : null}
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
        <PageHeader title={t("team.title")} />
        <EmptyState icon="user" title={t("team.noAccess")} body={t("team.noAccessBody")} />
      </>
    );
  }
  const { members, invites, member } = props;
  const isOpen = member.member !== null;
  return (
    <>
      {/* Its own layer, so the banners stay under an open panel, which keeps its room free. */}
      <div className={isOpen ? DRAWER_ROOM : undefined} style={{ isolation: "isolate" }}>
        <LateAssigns late={member.job.late} />
        <PageHeader
          title={t("team.title")}
          subtitle={members && invites ? teamHeader(members, invites) : undefined}
          actions={
            <Button onPress={props.invite.onNew}>
              <Icon name="plus" size={18} />
              {t("team.inviteTech")}
            </Button>
          }
        />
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
  const invite = useTeamInvites(team.businessId, team.onLost);
  const now = useNow();
  const member = useMember(team.businessId, team.members, team.actions, team.onLost);
  const pastView = usePastMembers(team.businessId, team.onLost);
  const pastMembers = team.pastMembers ?? [];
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
      onRetry={team.onRetry}
    />
  );
}

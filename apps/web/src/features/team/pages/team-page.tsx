// `/team`: the owner's members and pending invites, Invite a tech with the join link, and a
// tech's drawer: share, turn off, turn back on (designs Team & roles, Invite person modal,
// Member drawer). The API decides who is on the team.
import type { PendingInvite, TeamMember } from "@jovi/shared";
import { t } from "../../../i18n";
import {
  Button,
  EmptyState,
  ErrorState,
  Icon,
  LoadingState,
  OfflineBanner,
  PageHeader,
} from "../../ui";
import { InviteDialog } from "../components/InviteDialog";
import { MemberDrawer } from "../components/MemberDrawer";
import { TeamTable } from "../components/TeamTable";
import { type MemberView, useMember } from "../hooks/use-member";
import { useTeam } from "../hooks/use-team";
import { type InviteView, useInvite } from "../hooks/use-team-actions";
import { needsFirstTech, type TeamPageState, teamHeader, teamRows } from "../team";

type PanelProps = {
  state: TeamPageState;
  /** Undefined unless the rows may show (ready, or held while offline). */
  members: TeamMember[] | undefined;
  invites: PendingInvite[] | undefined;
  invite: InviteView;
  member: MemberView;
  onRetry: () => void;
};

function Body({ state, members, invites, member, onRetry }: Omit<PanelProps, "invite">) {
  if (state === "loading") return <LoadingState label={t("team.loading")} />;
  if (!members || !invites) {
    if (state === "offline") return <OfflineBanner onRetry={onRetry} />;
    return <ErrorState title={t("team.error")} body={t("team.errorBody")} onRetry={onRetry} />;
  }
  return (
    <>
      {state === "offline" ? <OfflineBanner onRetry={onRetry} /> : null}
      <TeamTable
        rows={teamRows(members, invites)}
        firstTech={needsFirstTech(members, invites)}
        openId={member.member?.userId}
        onOpen={member.onOpen}
      />
      <MemberDrawer view={member} />
    </>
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
  const { members, invites } = props;
  return (
    <>
      <PageHeader
        title={t("team.title")}
        subtitle={members && invites ? teamHeader(members, invites) : undefined}
        actions={
          <Button onPress={props.invite.onOpen}>
            <Icon name="plus" size={18} />
            {t("team.inviteTech")}
          </Button>
        }
      />
      <Body {...props} />
      <InviteDialog invite={props.invite} />
    </>
  );
}

/** `/team`: members first, then pending invites; invite a tech by phone; change a tech (F18). */
export function TeamPage() {
  const team = useTeam();
  const invite = useInvite(team.businessId, team.onLost);
  const member = useMember(team.businessId, team.members, team.actions, team.onLost);
  return (
    <TeamPanel
      state={team.state}
      members={team.members}
      invites={team.invites}
      invite={invite}
      member={member}
      onRetry={team.onRetry}
    />
  );
}

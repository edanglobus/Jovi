// Team in the new look (B914, design/v4/servlex-look/8-the-business.webp): where each tech is now, who still has to join,
// and one button at the bottom. Words in ../team-look.ts.
import { tokens } from "@jovi/shared";
import {
  Button,
  EmptyRow,
  FormNote,
  GroupCard,
  JobRow,
  LoadingRows,
  NewGroups,
  PageFooter,
} from "@jovi/ui";
import { router } from "expo-router";
import { RefreshControl, ScrollView, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { BackPage } from "../../shell";
import { useTeam } from "../hooks/use-team";
import { inviteHref, type TeamView } from "../team";
import { type BoardRead, boardNow, teamNow, techLook, waitingLook } from "../team-look";

type Props = { businessId: string; read: BoardRead | undefined };

export function NewTeam({ businessId, read }: Props) {
  const { view, isReading, isPulled, pull, readAgain } = useTeam(businessId);
  const { bottom } = useSafeAreaInsets();
  const ready = view.kind === "ready" ? view : null;
  return (
    <NewGroups>
      <BackPage
        title={t("team.title")}
        {...(ready?.count && { subtitle: ready.count })}
        parent={{ label: t("businessSettings.back"), href: `/business/${businessId}` }}
        footer={
          ready ? (
            <PageFooter isFloating bottomInset={bottom}>
              <Button icon="user-plus" onPress={() => router.push(inviteHref(businessId))}>
                {t("team.invite.title")}
              </Button>
            </PageFooter>
          ) : undefined
        }
      >
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: (ready ? 0 : bottom) + tokens.space[6] },
          ]}
          refreshControl={<RefreshControl refreshing={isPulled} onRefresh={pull} />}
        >
          {view.kind === "ready" ? (
            <Ready view={view} read={read} />
          ) : (
            <NotReady view={view} isReading={isReading} onReadAgain={readAgain} />
          )}
        </ScrollView>
      </BackPage>
    </NewGroups>
  );
}

type ReadyView = Extract<TeamView, { kind: "ready" }>;

function Ready({ view, read }: { view: ReadyView; read: BoardRead | undefined }) {
  const { offline, invites, waiting, techs } = view;
  const now = teamNow(boardNow(read));
  const at = new Date();
  return (
    <>
      {offline ? <FormNote announce>{offline}</FormNote> : null}
      {techs ? (
        <GroupCard title={t("team.look.now")} titleStep="arrived">
          {techs.rows.map((row) => (
            <JobRow key={row.id} {...techLook(row, now)} onPress={() => router.push(row.href)} />
          ))}
        </GroupCard>
      ) : null}
      {waiting ? (
        <GroupCard title={waiting.title} titleStep="waiting">
          {waiting.rows.map((row, index) => {
            const invite = invites[index];
            if (!invite) return null;
            const { action, ...words } = waitingLook(invite, row, at);
            const open = () => router.push(row.href);
            return (
              <JobRow
                key={row.id}
                {...words}
                action={{ ...action, onPress: open }}
                onPress={open}
              />
            );
          })}
        </GroupCard>
      ) : null}
      {view.empty ? (
        <GroupCard>
          <EmptyRow icon="users" title={t("team.look.empty")} body={t("team.look.emptyBody")} />
        </GroupCard>
      ) : null}
    </>
  );
}

function NotReady({
  view,
  isReading,
  onReadAgain,
}: {
  view: Exclude<TeamView, ReadyView>;
  isReading: boolean;
  onReadAgain: () => void;
}) {
  if (view.kind === "loading") {
    return (
      <GroupCard title={view.text}>
        <LoadingRows rows={3} shape="avatar" />
      </GroupCard>
    );
  }
  if (view.kind === "refused") return <FormNote announce>{view.text}</FormNote>;
  return (
    <>
      <FormNote tone="error">{view.text}</FormNote>
      <Button variant="secondary" loading={isReading} onPress={onReadAgain}>
        {view.retry}
      </Button>
    </>
  );
}

const styles = StyleSheet.create({
  content: { gap: tokens.space[5], paddingTop: tokens.space[2] },
});

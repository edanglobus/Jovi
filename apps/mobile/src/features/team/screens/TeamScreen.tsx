// Team, opened from Business settings (B480, design/v4/invite-tech/phone-team.png): who is waiting to join, then the techs.
// ../team.ts says what shows; this draws it.
import { tokens } from "@jovi/shared";
import { Button, FormNote, GroupCard, ListRow, space, themed } from "@jovi/ui";
import { router } from "expo-router";
import { RefreshControl, ScrollView, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { BackPage } from "../../shell";
import { NewTeam } from "../components/NewTeam";
import { useTeam } from "../hooks/use-team";
import type { TeamView, TechRow, WaitingRow } from "../team";
import type { BoardRead } from "../team-look";

type Props = {
  businessId: string;
  /** The board of the business, for the new look only. */
  board?: BoardRead | undefined;
};

export function TeamScreen({ businessId, board }: Props) {
  return useIsNewLook() ? (
    <NewTeam businessId={businessId} read={board} />
  ) : (
    <Team businessId={businessId} />
  );
}

function Team({ businessId }: { businessId: string }) {
  const styles = useStyles();
  const { view, isReading, isPulled, pull, readAgain } = useTeam(businessId);
  const { bottom } = useSafeAreaInsets();
  const ready = view.kind === "ready" ? view : null;
  const invite = ready?.invite;
  return (
    <BackPage
      title={t("team.title")}
      subtitle={ready?.subtitle}
      parent={{ label: t("businessSettings.back"), href: `/business/${businessId}` }}
      end={
        invite ? (
          <Button size="md" onPress={() => router.push(invite.href)}>
            {invite.label}
          </Button>
        ) : null
      }
    >
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottom + space.xxl }]}
        refreshControl={<RefreshControl refreshing={isPulled} onRefresh={pull} />}
      >
        <Content view={view} isReading={isReading} onReadAgain={readAgain} />
      </ScrollView>
    </BackPage>
  );
}

function Content({
  view,
  isReading,
  onReadAgain,
}: {
  view: TeamView;
  isReading: boolean;
  onReadAgain: () => void;
}) {
  const styles = useStyles();
  if (view.kind === "failed") {
    return (
      <>
        <FormNote tone="error">{view.text}</FormNote>
        <Button variant="secondary" loading={isReading} onPress={onReadAgain}>
          {view.retry}
        </Button>
      </>
    );
  }
  if (view.kind !== "ready") return <FormNote announce>{view.text}</FormNote>;
  const { offline, waiting, techs, empty } = view;
  return (
    <>
      {offline ? <FormNote announce>{offline}</FormNote> : null}
      {waiting ? <GroupCard title={waiting.title}>{waiting.rows.map(waitingRow)}</GroupCard> : null}
      {techs ? (
        <GroupCard title={techs.title} count={techs.share}>
          {techs.rows.map(techRow)}
        </GroupCard>
      ) : null}
      {empty ? (
        <>
          <Text style={styles.empty}>{empty.line}</Text>
          <Button onPress={() => router.push(empty.action.href)}>{empty.action.label}</Button>
        </>
      ) : null}
    </>
  );
}

// Called, not drawn as components: GroupCard puts a line between its own children.
function waitingRow({ id, name, line, tone, again, spoken, href }: WaitingRow) {
  const open = () => router.push(href);
  return (
    <ListRow
      key={id}
      avatar={name}
      title={name}
      line={line}
      tone={tone}
      onPress={open}
      end={
        again ? (
          <Button variant="tertiary" size="sm" aria-label={spoken} onPress={open}>
            {again}
          </Button>
        ) : null
      }
    />
  );
}

function techRow({ id, avatar, name, line, percent, href }: TechRow) {
  return (
    <ListRow
      key={id}
      {...(avatar ? { avatar } : { icon: "user" as const })}
      title={name}
      {...(line && { line })}
      amount={percent}
      onPress={() => router.push(href)}
    />
  );
}

const useStyles = themed((colors) => ({
  content: { gap: space.lg },
  empty: { ...tokens.text.body, color: colors.text.tertiary },
}));

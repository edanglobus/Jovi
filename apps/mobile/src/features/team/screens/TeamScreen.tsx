// Team, opened from Business settings (B480, design/v4/invite-tech/phone-team.png): who is waiting to join, then the techs.
// ../team.ts says what shows; this draws it.
import { Button, FormNote, GroupCard, ListRow, space, TabPage, textStyles, themed } from "@jovi/ui";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { backToBusiness, useTeam } from "../hooks/use-team";
import type { TeamView, TechRow, WaitingRow } from "../team";

export function TeamScreen({ businessId }: { businessId: string }) {
  const styles = useStyles();
  const { view, isReading, isPulled, pull, readAgain } = useTeam(businessId);
  const { top, bottom } = useSafeAreaInsets();
  const ready = view.kind === "ready" ? view : null;
  const invite = ready?.invite;
  return (
    <TabPage
      title={t("team.title")}
      subtitle={ready?.subtitle}
      back={{ label: t("businessSettings.back"), onPress: () => backToBusiness(businessId) }}
      end={
        invite ? (
          <Button size="md" onPress={() => router.push(invite.href)}>
            {invite.label}
          </Button>
        ) : null
      }
      topInset={top}
    >
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottom + space.xxl }]}
        refreshControl={<RefreshControl refreshing={isPulled} onRefresh={pull} />}
      >
        <Content view={view} isReading={isReading} onReadAgain={readAgain} />
      </ScrollView>
    </TabPage>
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
      {waiting ? <Section title={waiting.title}>{waiting.rows.map(waitingRow)}</Section> : null}
      {techs ? <Section title={techs.title}>{techs.rows.map(techRow)}</Section> : null}
      {empty ? (
        <>
          <Text style={styles.empty}>{empty.line}</Text>
          <Button onPress={() => router.push(empty.action.href)}>{empty.action.label}</Button>
        </>
      ) : null}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        {title}
      </Text>
      <GroupCard>{children}</GroupCard>
    </View>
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
  content: { gap: space.xl },
  section: { gap: space.sm },
  sectionTitle: { ...textStyles.subhead, color: colors.legacy.inkMuted },
  empty: { ...textStyles.body, color: colors.legacy.inkMuted },
}));

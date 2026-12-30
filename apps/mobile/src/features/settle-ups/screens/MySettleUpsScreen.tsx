// My settle-ups (design earnings 73:4251, states-earnings): the tech's balance right now with the
// day it settles, and their past settle-ups, newest first. A past row opens One settle-up.
import { tokens } from "@jovi/shared";
import { EmptyRow, FormNote, GroupCard, ListRow, NewGroups } from "@jovi/ui";
import { useRouter } from "expo-router";
import { ScrollView, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { BackPage, ReadNote } from "../../shell";
import { useMySettleUps } from "../hooks/use-my-settle-ups";
import {
  canOpenMySettleUps,
  type MySettleUpsState,
  mySettleUpsHeader,
  mySettleUpsStateCard,
  pastRowRoute,
  pastSection,
  rightNowCard,
  rightNowRoute,
} from "../my-settle-ups";

export function MySettleUpsScreen() {
  const signedIn = useSignedIn();
  const businessId = signedIn ? canOpenMySettleUps(signedIn.businesses) : null;
  if (!signedIn || !businessId) return null;
  return <MySettleUps businessId={businessId} userId={signedIn.userId} />;
}

function MySettleUps({ businessId, userId }: { businessId: string; userId: string }) {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const mine = useMySettleUps(businessId, userId);
  const isNewLook = useIsNewLook();
  const header = mySettleUpsHeader(mine.businessName);

  const body = () => {
    if (mine.state !== "ready") return <NotReady state={mine.state} retry={mine.retry} />;
    const now = rightNowCard({
      balances: mine.balances,
      userId,
      businessName: mine.businessName,
      settleUpDay: mine.settleUpDay,
      lastClosedAt: mine.lastClosedAt,
      timeZone: mine.timeZone ?? "UTC",
    });
    const past = pastSection({
      pages: mine.pages,
      userId,
      businessName: mine.businessName,
      now: new Date(),
    });
    return (
      <>
        <GroupCard title={now.title} line={now.since ?? undefined}>
          <ListRow
            title={now.label}
            line={now.settleOn ?? undefined}
            amount={now.amount ?? undefined}
            onPress={() => router.push(rightNowRoute())}
          />
        </GroupCard>
        <GroupCard title={past.title} line={past.rows.length > 1 ? past.subtitle : undefined}>
          {past.rows.length === 0 ? (
            <EmptyRow icon="wallet" {...past.empty} />
          ) : (
            past.rows.map((row) => (
              <ListRow
                key={row.id}
                title={row.title}
                line={row.period}
                amount={row.amount}
                onPress={() => router.push(pastRowRoute(row.id, businessId))}
              />
            ))
          )}
        </GroupCard>
        {mine.loadingMore ? <FormNote>{t("mySettleUps.loadMore")}</FormNote> : null}
      </>
    );
  };

  const page = (
    <BackPage {...header} parent={{ label: t("tabs.money"), href: "/money" }}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottom + tokens.space[6] }]}
        onScroll={({ nativeEvent: e }) => {
          // Near the end: the next page loads under the same Past card.
          if (e.layoutMeasurement.height + e.contentOffset.y >= e.contentSize.height - 200) {
            mine.loadMore();
          }
        }}
        scrollEventThrottle={200}
      >
        {body()}
      </ScrollView>
    </BackPage>
  );
  return isNewLook ? <NewGroups>{page}</NewGroups> : page;
}

function NotReady({ state, retry }: { state: MySettleUpsState; retry: () => void }) {
  const card = mySettleUpsStateCard(state);
  if (!card) return null;
  if (state === "empty") {
    return (
      <GroupCard>
        <EmptyRow icon="wallet" title={card.title} body={card.body ?? undefined} />
      </GroupCard>
    );
  }
  return (
    <ReadNote
      isPage
      text={card.title}
      line={card.body ?? undefined}
      isError={state === "failed"}
      retry={card.action === null ? undefined : { label: card.action, onPress: retry }}
    />
  );
}

const styles = StyleSheet.create({ content: { gap: tokens.space[4] } });

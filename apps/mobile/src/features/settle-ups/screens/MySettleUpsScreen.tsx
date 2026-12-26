// My settle-ups (design earnings 73:4251, states-earnings): the tech's balance right now with the
// day it settles, and their past settle-ups, newest first. A past row opens One settle-up.
import {
  Icon,
  IconButton,
  PressArea,
  radius,
  StateCard,
  space,
  textStyles,
  themed,
  useColors,
} from "@jovi/ui";
import { useRouter } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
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
  const colors = useColors();
  const styles = useStyles();
  const router = useRouter();
  const mine = useMySettleUps(businessId, userId);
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
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <Text style={styles.headline}>{now.title}</Text>
            {now.since ? <Text style={styles.muted}>{now.since}</Text> : null}
          </View>
          <PressArea
            accessibilityRole="button"
            accessibilityLabel={[now.label, now.amount, now.settleOn]
              .filter((part) => part !== null)
              .join(", ")}
            onPress={() => router.push(rightNowRoute())}
            style={styles.row}
          >
            <View style={styles.rowText}>
              <Text style={styles.headline}>{now.label}</Text>
              {now.settleOn ? <Text style={styles.muted}>{now.settleOn}</Text> : null}
            </View>
            {now.amount ? <Text style={styles.amount}>{now.amount}</Text> : null}
            <Icon name="chevron-forward" color={colors.legacy.inkFaint} />
          </PressArea>
        </View>
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <Text style={styles.headline}>{past.title}</Text>
            <Text style={styles.muted}>{past.subtitle}</Text>
          </View>
          {past.rows.length === 0 ? (
            <View style={styles.row}>
              <View style={styles.rowText}>
                <Text style={styles.headline}>{past.empty.title}</Text>
                <Text style={styles.muted}>{past.empty.body}</Text>
              </View>
            </View>
          ) : (
            past.rows.map((row, index) => (
              <PressArea
                key={row.id}
                accessibilityRole="button"
                accessibilityLabel={`${row.title}, ${row.period}, ${row.amount}`}
                onPress={() => router.push(pastRowRoute(row.id, businessId))}
                style={[styles.row, index > 0 && styles.separated]}
              >
                <View style={styles.rowText}>
                  <Text style={styles.headline}>{row.title}</Text>
                  <Text style={styles.muted}>{row.period}</Text>
                </View>
                <Text style={styles.amount}>{row.amount}</Text>
                <Icon name="chevron-forward" color={colors.legacy.inkFaint} />
              </PressArea>
            ))
          )}
        </View>
        {mine.loadingMore ? <Text style={styles.muted}>{t("mySettleUps.loadMore")}</Text> : null}
      </>
    );
  };

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.backRow}>
        <IconButton
          icon="chevron-back"
          accessibilityLabel={t("mySettleUps.back")}
          onPress={() => router.back()}
        />
        <Text style={styles.muted}>{t("mySettleUps.back")}</Text>
      </View>
      <ScrollView
        contentContainerStyle={styles.content}
        onScroll={({ nativeEvent: e }) => {
          // Near the end: the next page loads under the same Past card.
          if (e.layoutMeasurement.height + e.contentOffset.y >= e.contentSize.height - 200) {
            mine.loadMore();
          }
        }}
        scrollEventThrottle={200}
      >
        <Text style={styles.muted}>{header.eyebrow}</Text>
        <Text accessibilityRole="header" style={styles.title}>
          {header.title}
        </Text>
        <Text style={styles.muted}>{header.subtitle}</Text>
        {body()}
      </ScrollView>
    </SafeAreaView>
  );
}

function NotReady({ state, retry }: { state: MySettleUpsState; retry: () => void }) {
  const card = mySettleUpsStateCard(state);
  if (!card) return null;
  const tone = state === "failed" ? "danger" : state === "offline" ? "warning" : "neutral";
  return (
    <StateCard
      tone={tone}
      title={card.title}
      body={card.body}
      action={card.action === null ? null : { label: card.action, onPress: retry }}
      inline
    />
  );
}

const useStyles = themed((colors) => ({
  screen: { flex: 1, backgroundColor: colors.legacy.background },
  backRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.lg,
  },
  content: { gap: space.md, padding: space.lg },
  title: { ...textStyles.largeTitle, color: colors.legacy.ink },
  card: {
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.legacy.separator,
    backgroundColor: colors.legacy.surface,
  },
  cardHead: { gap: space.xs, paddingBottom: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.md },
  separated: { borderTopWidth: 1, borderTopColor: colors.legacy.separator },
  // Text wraps; the amount never shrinks or cuts.
  rowText: { flex: 1, gap: space.xs },
  amount: { ...textStyles.headline, color: colors.legacy.ink, flexShrink: 0 },
  headline: { ...textStyles.headline, color: colors.legacy.ink },
  muted: { ...textStyles.callout, color: colors.legacy.inkMuted },
}));

// Settle-ups (design new-settle-ups-job-share-and-give-backs S.1, S.3): every closed settle-up,
// newest first, grouped by month, with a chip per tech. A row opens One settle-up.
import { tokens } from "@jovi/shared";
import { EmptyRow, FilterChips, FormNote, GroupCard, ListRow, LoadingRows } from "@jovi/ui";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { BackPage, ReadNote } from "../../shell";
import { useSettleUps } from "../hooks/use-settle-ups";
import {
  canOpenSettleUps,
  type SettleUpsState,
  settleUpChips,
  settleUpGroups,
  settleUpRoute,
  settleUpsEmpty,
} from "../settle-ups";

/** The chip of every tech. */
const ALL = "all";

export function SettleUpsScreen() {
  const signedIn = useSignedIn();
  const businessId = signedIn ? canOpenSettleUps(signedIn.businesses) : null;
  if (!businessId) return null;
  return <SettleUps businessId={businessId} />;
}

function SettleUps({ businessId }: { businessId: string }) {
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const [techId, setTechId] = useState<string | null>(null);
  const list = useSettleUps(businessId, techId);
  const timeZone = list.first?.timeZone;
  const groups = timeZone ? settleUpGroups(list.items, timeZone, new Date()) : [];

  return (
    <BackPage
      title={t("settleUps.title")}
      subtitle={t("settleUps.subtitle")}
      parent={{ label: t("tabs.money"), href: "/money" }}
    >
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottom + tokens.space[6] }]}
        onScroll={({ nativeEvent: e }) => {
          // Near the end: the next page loads under the same month groups.
          if (e.layoutMeasurement.height + e.contentOffset.y >= e.contentSize.height - 200) {
            list.loadMore();
          }
        }}
        scrollEventThrottle={200}
      >
        {list.first && list.first.techs.length > 0 ? (
          <FilterChips
            label={t("settleUps.whose")}
            chips={settleUpChips(list.first.techs, techId).map((chip) => ({
              id: chip.techId ?? ALL,
              label: chip.label,
              on: chip.selected,
            }))}
            onPress={(id) => setTechId(id === ALL ? null : id)}
          />
        ) : null}
        {list.state === "ready" ? (
          groups.map((group) => (
            <GroupCard key={group.key} title={group.title}>
              {group.rows.map((row) => (
                <ListRow
                  key={row.id}
                  avatar={row.name}
                  title={row.title}
                  line={row.period}
                  amount={row.amount}
                  onPress={() => router.push(settleUpRoute(row.id))}
                />
              ))}
            </GroupCard>
          ))
        ) : (
          <NotReady state={list.state} retry={list.retry} />
        )}
        {list.loadingMore ? <FormNote>{t("settleUps.loadMore")}</FormNote> : null}
      </ScrollView>
    </BackPage>
  );
}

function NotReady({ state, retry }: { state: SettleUpsState; retry: () => void }) {
  const again = { label: t("history.retry"), onPress: retry };
  switch (state) {
    case "loading":
      return (
        <GroupCard title={t("settleUps.loading")}>
          <LoadingRows rows={3} shape="avatar" />
        </GroupCard>
      );
    case "offline":
      return <ReadNote text={t("history.offline")} line={t("history.offlineBody")} retry={again} />;
    case "refused":
      return <ReadNote text={t("settleUps.refused")} retry={again} />;
    case "empty":
      return (
        <GroupCard>
          <EmptyRow icon="wallet" {...settleUpsEmpty()} />
        </GroupCard>
      );
    default:
      return (
        <ReadNote
          text={t("settleUps.failed")}
          line={t("history.failedBody")}
          isError
          retry={again}
        />
      );
  }
}

const styles = StyleSheet.create({ content: { gap: tokens.space[4] } });

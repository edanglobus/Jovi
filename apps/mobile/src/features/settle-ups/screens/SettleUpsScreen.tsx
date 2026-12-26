// Settle-ups (design new-settle-ups-job-share-and-give-backs S.1, S.3): every closed settle-up,
// newest first, grouped by month, with a chip per tech. A row opens One settle-up.
import { colors, IconButton, radius, StateCard, space, textStyles } from "@jovi/ui";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { useSettleUps } from "../hooks/use-settle-ups";
import {
  canOpenSettleUps,
  settleUpChips,
  settleUpGroups,
  settleUpRoute,
  settleUpsEmpty,
} from "../settle-ups";

export function SettleUpsScreen() {
  const signedIn = useSignedIn();
  const businessId = signedIn ? canOpenSettleUps(signedIn.businesses) : null;
  if (!businessId) return null;
  return <SettleUps businessId={businessId} />;
}

function SettleUps({ businessId }: { businessId: string }) {
  const router = useRouter();
  const [techId, setTechId] = useState<string | null>(null);
  const list = useSettleUps(businessId, techId);
  const timeZone = list.first?.timeZone;
  const groups = timeZone ? settleUpGroups(list.items, timeZone, new Date()) : [];

  const body = () => {
    switch (list.state) {
      case "loading":
        return <StateCard tone="neutral" title={t("settleUps.loading")} inline />;
      case "failed":
        return (
          <StateCard
            tone="danger"
            title={t("settleUps.failed")}
            body={t("history.failedBody")}
            action={{ label: t("history.retry"), onPress: list.retry }}
            inline
          />
        );
      case "offline":
        return (
          <StateCard
            tone="warning"
            title={t("history.offline")}
            body={t("history.offlineBody")}
            action={{ label: t("history.checkConnection"), onPress: list.retry }}
            inline
          />
        );
      case "refused":
        return (
          <StateCard
            tone="neutral"
            title={t("settleUps.refused")}
            action={{ label: t("history.retry"), onPress: list.retry }}
            inline
          />
        );
      case "empty": {
        const empty = settleUpsEmpty();
        return <StateCard tone="neutral" title={empty.title} body={empty.body} inline />;
      }
      case "ready":
        return groups.map((group) => (
          <View key={group.key} style={styles.group}>
            <Text style={styles.groupTitle}>{group.title}</Text>
            <View style={styles.card}>
              {group.rows.map((row, index) => (
                <Pressable
                  key={row.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${row.name}, ${row.period}, ${row.amount}, ${row.direction}`}
                  onPress={() => router.push(settleUpRoute(row.id))}
                  style={[styles.row, index > 0 && styles.separated]}
                >
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{row.initial}</Text>
                  </View>
                  <View style={styles.rowText}>
                    <Text style={styles.headline}>{row.name}</Text>
                    <Text style={styles.muted}>{row.period}</Text>
                  </View>
                  <View style={styles.rowEnd}>
                    <Text style={styles.headline}>{row.amount}</Text>
                    <Text style={styles.muted}>{row.direction}</Text>
                  </View>
                  <Text style={styles.chevron}>›</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ));
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.backRow}>
        <IconButton
          icon="chevron-back"
          accessibilityLabel={t("settleUps.back")}
          onPress={() => router.back()}
        />
        <Text style={styles.muted}>{t("settleUps.back")}</Text>
      </View>
      <ScrollView
        contentContainerStyle={styles.content}
        onScroll={({ nativeEvent: e }) => {
          // Near the end: the next page loads under the same month groups.
          if (e.layoutMeasurement.height + e.contentOffset.y >= e.contentSize.height - 200) {
            list.loadMore();
          }
        }}
        scrollEventThrottle={200}
      >
        <Text style={styles.muted}>{t("settleUps.eyebrow")}</Text>
        <Text accessibilityRole="header" style={styles.title}>
          {t("settleUps.title")}
        </Text>
        <Text style={styles.muted}>{t("settleUps.subtitle")}</Text>
        {list.first && list.first.techs.length > 0 ? (
          <ScrollView horizontal contentContainerStyle={styles.chips}>
            {settleUpChips(list.first.techs, techId).map((chip) => (
              <Pressable
                key={chip.techId ?? "all"}
                accessibilityRole="button"
                accessibilityState={{ selected: chip.selected }}
                onPress={() => setTechId(chip.techId)}
                style={[styles.chip, chip.selected && styles.chipOn]}
              >
                <Text style={chip.selected ? styles.chipTextOn : styles.chipText}>
                  {chip.label}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
        {body()}
        {list.loadingMore ? <Text style={styles.muted}>{t("settleUps.loadMore")}</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  backRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.lg,
  },
  content: { gap: space.md, padding: space.lg },
  title: { ...textStyles.largeTitle, color: colors.ink },
  chips: { gap: space.sm },
  chip: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { ...textStyles.callout, color: colors.ink },
  chipTextOn: { ...textStyles.callout, color: colors.surface },
  group: { gap: space.sm },
  groupTitle: { ...textStyles.headline, color: colors.ink },
  card: {
    paddingHorizontal: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
  },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.md },
  separated: { borderTopWidth: 1, borderTopColor: colors.separator },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
  avatarText: { ...textStyles.headline, color: colors.ink },
  rowText: { flex: 1, gap: space.xs },
  rowEnd: { alignItems: "flex-end", gap: space.xs },
  headline: { ...textStyles.headline, color: colors.ink },
  chevron: { ...textStyles.body, color: colors.inkFaint },
  muted: { ...textStyles.callout, color: colors.inkMuted },
});

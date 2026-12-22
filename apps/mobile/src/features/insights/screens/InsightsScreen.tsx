// Monthly Insights / This month (design owner-companion-monthly-insights and its states): the month
// picker, "vs last month" and the number tiles. A tech (scope own) sees My month instead (B144).
import { monthChoices } from "@jovi/shared";
import {
  LegacyButton as Button,
  type Choice,
  ChoiceChips,
  colors,
  radius,
  space,
  textStyles,
} from "@jovi/ui";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { MyMonth } from "../components/MyMonth";
import { useMonthInsights } from "../hooks/use-month-insights";
import {
  type InsightTile,
  insightsBusiness,
  insightTiles,
  monthBefore,
  monthName,
} from "../insights";

export function InsightsScreen() {
  const signedIn = useSignedIn();
  const businessId = signedIn ? insightsBusiness(signedIn.businesses) : null;
  return (
    <SafeAreaView style={styles.screen}>
      <Header />
      {businessId ? <ThisMonth businessId={businessId} /> : null}
    </SafeAreaView>
  );
}

function Header() {
  const router = useRouter();
  return (
    <View style={styles.header}>
      <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={space.md}>
        <Text style={styles.muted}>{`‹ ${t("insights.header")}`}</Text>
      </Pressable>
      <Text accessibilityRole="header" style={styles.title}>
        {t("insights.title")}
      </Text>
    </View>
  );
}

function ThisMonth({ businessId }: { businessId: string }) {
  const [month, setMonth] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  // The business's current month, from the first answer (asked with no month).
  const [current, setCurrent] = useState<string | null>(null);
  const { query, state } = useMonthInsights(businessId, month);
  const data = query.data;

  if (state === "loading" || state === "failed" || state === "offline" || state === "gone") {
    return (
      <View style={[styles.card, styles.margin]}>
        <Text style={styles.muted}>{t(`insights.${state}`)}</Text>
        {state === "loading" || state === "gone" ? null : (
          <Button
            variant="tinted"
            label={t("insights.retry")}
            onPress={() => void query.refetch()}
          />
        )}
      </View>
    );
  }
  if (!data) return null;

  const shown = data.month;
  const choices: Choice<string>[] = monthChoices(current ?? shown).map((value) => ({
    value,
    label: monthName(value),
  }));
  const picker = (
    <ChoiceChips
      label={t("insights.pickMonth")}
      choices={choices}
      picked={shown}
      onPick={(value) => {
        if (current === null) setCurrent(shown);
        if (value) setMonth(value);
        setPicking(false);
      }}
    />
  );

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.row}>
        <Button
          variant="primary"
          size="small"
          label={monthName(shown)}
          onPress={() => setPicking(!picking)}
        />
        <Text style={styles.muted}>
          {t("insights.vs", { month: monthName(monthBefore(shown), false) })}
        </Text>
      </View>
      <Text style={styles.muted}>
        {t(data.scope === "own" ? "insights.scopeOwn" : "insights.scopeBusiness")}
      </Text>
      {picking ? picker : null}
      {state === "empty" ? (
        <View style={styles.card}>
          <Text style={styles.headline}>{t("insights.empty")}</Text>
          <Text style={styles.muted}>{t("insights.emptyBody")}</Text>
          <Button
            variant="accent"
            label={t("insights.changeRange")}
            onPress={() => setPicking(true)}
          />
        </View>
      ) : data.myMonth ? (
        <MyMonth month={data} mine={data.myMonth} />
      ) : (
        <View style={styles.grid}>
          {insightTiles(data).map((tile) => (
            <Tile key={tile.key} tile={tile} />
          ))}
        </View>
      )}
    </ScrollView>
  );
}

function Tile({ tile }: { tile: InsightTile }) {
  const { change } = tile;
  const good =
    change && change.direction !== "same" && (change.direction === "down") === tile.lowerIsBetter;
  return (
    <View style={[styles.card, styles.tile]} accessible>
      <Text style={styles.caption}>{tile.label}</Text>
      <Text style={styles.number}>{tile.value}</Text>
      {change ? (
        <Text
          style={[styles.caption, { color: good ? colors.success : colors.danger }]}
          accessibilityLabel={
            change.direction === "same"
              ? t("insights.same")
              : t(change.direction === "up" ? "insights.up" : "insights.down", {
                  amount: change.text,
                })
          }
        >
          {change.direction === "same"
            ? t("insights.same")
            : `${change.direction === "up" ? "↑" : "↓"} ${change.text}`}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { gap: space.md, paddingHorizontal: space.lg, paddingTop: space.md },
  title: { ...textStyles.largeTitle, color: colors.ink },
  content: { gap: space.md, padding: space.lg },
  margin: { margin: space.lg },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
  card: {
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
  },
  tile: { flexBasis: "47%", flexGrow: 1 },
  headline: { ...textStyles.headline, color: colors.ink },
  number: { ...textStyles.numberL, color: colors.ink },
  caption: { ...textStyles.caption, color: colors.inkMuted },
  muted: { ...textStyles.callout, color: colors.inkMuted },
});

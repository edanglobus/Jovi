// History & Export / Month detail (design owner-companion-history-and-export and its states): the
// month's tiles, the Filters and Closed chips, the job list, and Export to Excel beside them.
import { dateTimeFormat } from "@jovi/shared";
import {
  LegacyButton as Button,
  PressArea,
  radius,
  space,
  TabPage,
  textStyles,
  themed,
} from "@jovi/ui";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { FlatList, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type TextKey, t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { usePageBack } from "../../shell";
import { monthDetailBackRoute } from "../archive";
import { BuildingSheet } from "../components/BuildingSheet";
import { FilterSheet } from "../components/FilterSheet";
import {
  defaultHistoryFilters,
  exportButtonOn,
  exportFailedWords,
  type HistoryFilters,
  historyBusiness,
  historyHeader,
  historyRow,
  historyRowRoute,
  historyTiles,
  monthParam,
} from "../history";
import { useExport } from "../hooks/use-export";
import { useFilterCount } from "../hooks/use-filter-count";
import { useMonthSubtitle } from "../hooks/use-history-months";
import { useMonthHistory } from "../hooks/use-month-history";

export function MonthDetailScreen() {
  const signedIn = useSignedIn();
  const params = useLocalSearchParams<{ month?: string }>();
  const businessId = signedIn ? historyBusiness(signedIn.businesses) : null;
  if (!businessId) return null;
  return <MonthDetail businessId={businessId} month={monthParam(params.month)} />;
}

const monthTitle = (month: string | null) =>
  month === null
    ? t("history.detailTitle")
    : dateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(
        new Date(`${month}-01T00:00:00Z`),
      );

function MonthDetail({ businessId, month }: { businessId: string; month: string | null }) {
  const styles = useStyles();
  const router = useRouter();
  const { top, bottom } = useSafeAreaInsets();
  const businesses = useSignedIn()?.businesses ?? {};
  const [filters, setFilters] = useState<HistoryFilters>(defaultHistoryFilters);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [picked, setPicked] = useState<HistoryFilters>(filters);
  const history = useMonthHistory(businessId, month, filters);
  const count = useFilterCount(history.ctx, picked, sheetOpen);
  const exporting = useExport();
  const { ctx, state } = history;
  const subtitle = useMonthSubtitle(businessId, ctx?.month);

  const back = usePageBack({ label: t("archive.title"), href: monthDetailBackRoute() });
  const title = monthTitle(month);
  // The list's totals carry the count, with the same filters (B302 picks instant or queued).
  const startExport = (press: "new" | "tryAgain") => {
    if (ctx) exporting.run.mutate({ ctx, filters, totals: history.first?.totals ?? [], press });
  };

  if (exporting.state !== "idle" && exporting.state !== "building") {
    return (
      <ExportStateScreen
        state={exporting.state}
        errorCode={exporting.errorCode}
        back={{ label: title, onPress: () => exporting.run.reset() }}
        onTryAgain={() => startExport("tryAgain")}
      />
    );
  }
  if (state !== "ready") {
    const look = listLooks[state];
    const onAction =
      state === "empty"
        ? () => router.dismissTo(monthDetailBackRoute())
        : state === "loading" || state === "gone"
          ? undefined
          : history.retry;
    return <StateScreen title={title} look={look} back={back} onAction={onAction} />;
  }
  if (!ctx) return null;

  const tiles = history.numbers ? historyTiles(history.numbers) : [];
  // B314: a done row opens Past job for someone who sees every job.
  const rows = history.items.map((item) => ({
    ...historyRow(item, ctx.timeZone),
    route: historyRowRoute(item, businesses),
  }));
  const header = (
    <View style={styles.top}>
      <View style={styles.tiles}>
        {tiles.map((tile) => (
          <View key={tile.key} style={[styles.card, styles.tile]} accessible>
            <Text style={styles.caption}>{tile.label}</Text>
            <Text style={styles.number}>{tile.value}</Text>
          </View>
        ))}
      </View>
      <View style={styles.chips}>
        <Chip
          label={t("history.filters")}
          on={false}
          onPress={() => {
            setPicked(filters);
            setSheetOpen(true);
          }}
        />
        <Chip
          label={t("history.closed")}
          on={filters.closed}
          onPress={() => setFilters({ ...filters, closed: !filters.closed })}
        />
        <View style={styles.export}>
          <Button
            variant="tinted"
            size="small"
            label={t("history.export")}
            disabled={!exportButtonOn(history.first)}
            onPress={() => startExport("new")}
          />
        </View>
      </View>
      <Text style={styles.headline}>
        {t(filters.closed ? "history.listTitle" : "history.listTitleAll")}
      </Text>
      <Text style={styles.caption}>{historyHeader(history.first?.totals ?? [])}</Text>
    </View>
  );

  return (
    <TabPage title={monthTitle(ctx.month)} subtitle={subtitle} back={back} topInset={top}>
      <FlatList
        data={rows}
        keyExtractor={(row) => row.id}
        ListHeaderComponent={header}
        contentContainerStyle={{ gap: space.sm, paddingBottom: bottom + space.xxl }}
        onEndReached={() => {
          if (history.list.hasNextPage && !history.list.isFetchingNextPage) {
            void history.list.fetchNextPage();
          }
        }}
        ListFooterComponent={
          history.list.isFetchingNextPage ? (
            <Text style={styles.caption}>{t("history.loadMore")}</Text>
          ) : undefined
        }
        renderItem={({ item }) => (
          <PressArea
            style={styles.row}
            accessible
            accessibilityRole={item.route ? "button" : undefined}
            disabled={!item.route}
            onPress={() => {
              if (item.route) router.push(item.route);
            }}
          >
            <View style={styles.rowText}>
              <Text style={styles.rowTitle} numberOfLines={1}>
                {item.title}
              </Text>
              <Text style={styles.caption} numberOfLines={1}>
                {item.subtitle}
              </Text>
            </View>
            <Text style={styles.amount}>{item.amount}</Text>
          </PressArea>
        )}
      />
      <FilterSheet
        open={sheetOpen}
        picked={picked}
        count={count}
        onChange={setPicked}
        onClose={() => setSheetOpen(false)}
        onShow={() => {
          setFilters(picked);
          setSheetOpen(false);
        }}
      />
      <BuildingSheet file={exporting.building} onClose={exporting.closeBuilding} />
    </TabPage>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const styles = useStyles();
  return (
    <PressArea
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[styles.chip, on && styles.chipOn]}
    >
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </PressArea>
  );
}

type PageBack = ReturnType<typeof usePageBack>;

interface StateLook {
  title: TextKey;
  body?: TextKey;
  action?: TextKey;
  tone: "plain" | "danger" | "warning";
}

const listLooks: Record<"loading" | "offline" | "failed" | "gone" | "empty", StateLook> = {
  loading: { title: "history.loading", tone: "plain" },
  empty: {
    title: "history.empty",
    body: "history.emptyBody",
    action: "history.backToHistory",
    tone: "plain",
  },
  failed: {
    title: "history.failed",
    body: "history.failedBody",
    action: "history.retry",
    tone: "danger",
  },
  offline: {
    title: "history.offline",
    body: "history.offlineBody",
    action: "history.checkConnection",
    tone: "warning",
  },
  gone: { title: "history.gone", tone: "plain" },
};

const exportLooks: Record<"exporting" | "offline" | "failed", StateLook> = {
  exporting: { title: "history.exporting", tone: "plain" },
  failed: {
    title: "history.exportFailed",
    body: "history.exportFailedBody",
    action: "history.retry",
    tone: "danger",
  },
  offline: listLooks.offline,
};

/** Exporting, offline or failed; Try again keeps the queue id (B302). */
function ExportStateScreen({
  state,
  errorCode,
  back,
  onTryAgain,
}: {
  state: "exporting" | "offline" | "failed";
  errorCode: string | null;
  back: PageBack;
  onTryAgain: () => void;
}) {
  return (
    <StateScreen
      title={t("history.exportTitle")}
      look={exportLooks[state]}
      body={state === "failed" ? exportFailedWords(errorCode).body : undefined}
      back={back}
      onAction={state === "exporting" ? undefined : onTryAgain}
    />
  );
}

function StateScreen({
  title,
  look,
  body,
  back,
  onAction,
}: {
  title: string;
  look: StateLook;
  /** Words that replace the look's body (the export failed state's reason, B302). */
  body?: string;
  back: PageBack;
  onAction: (() => void) | undefined;
}) {
  const styles = useStyles();
  const { top, bottom } = useSafeAreaInsets();
  const tone =
    look.tone === "danger"
      ? styles.danger
      : look.tone === "warning"
        ? styles.warning
        : styles.surface;
  return (
    <TabPage title={title} back={back} topInset={top}>
      <View style={styles.stateBody}>
        <View style={[styles.card, tone]}>
          <Text style={look.body ? styles.headline : styles.muted}>{t(look.title)}</Text>
          {body !== undefined ? (
            <Text style={styles.muted}>{body}</Text>
          ) : look.body ? (
            <Text style={styles.muted}>{t(look.body)}</Text>
          ) : null}
        </View>
      </View>
      {look.action && onAction ? (
        <View style={{ paddingBottom: bottom + space.lg }}>
          <Button variant="accent" label={t(look.action)} onPress={onAction} />
        </View>
      ) : null}
    </TabPage>
  );
}

const useStyles = themed((colors) => ({
  top: { gap: space.md, paddingBottom: space.sm },
  stateBody: { flex: 1 },
  tiles: { flexDirection: "row", gap: space.md },
  tile: { flex: 1 },
  card: {
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.legacy.separator,
  },
  surface: { backgroundColor: colors.legacy.surface },
  danger: { backgroundColor: colors.legacy.dangerSoft },
  warning: { backgroundColor: colors.legacy.warningSoft },
  chips: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm },
  export: { marginStart: "auto" },
  chip: {
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.legacy.separator,
    backgroundColor: colors.legacy.surface,
  },
  chipOn: { borderColor: colors.legacy.accent, backgroundColor: colors.legacy.accentSoft },
  chipText: { ...textStyles.callout, color: colors.legacy.ink },
  chipTextOn: { color: colors.legacy.accent },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.legacy.surface,
  },
  rowText: { flex: 1, gap: space.xs },
  rowTitle: { ...textStyles.headline, color: colors.legacy.ink },
  amount: { ...textStyles.headline, color: colors.legacy.ink },
  headline: { ...textStyles.headline, color: colors.legacy.ink },
  number: { ...textStyles.numberL, color: colors.legacy.ink },
  caption: { ...textStyles.caption, color: colors.legacy.inkMuted },
  muted: { ...textStyles.callout, color: colors.legacy.inkMuted },
}));

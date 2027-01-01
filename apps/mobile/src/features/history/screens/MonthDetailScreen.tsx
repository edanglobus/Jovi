// Month detail (B27): the month's two numbers, its jobs with their filters, and the Excel file of what shows.
import { dateTimeFormat, tokens } from "@jovi/shared";
import { Button, CardPart, FilterChips, FormNote, ListRow, StatStrip, TabPage } from "@jovi/ui";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { ReadNote, usePageBack } from "../../shell";
import { monthDetailBackRoute } from "../archive";
import { BuildingSheet } from "../components/BuildingSheet";
import { FilterSheet } from "../components/FilterSheet";
import { HistoryNote, NothingHere } from "../components/HistoryNote";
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
  isFiltered,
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
  const router = useRouter();
  const { top, bottom } = useSafeAreaInsets();
  const signedIn = useSignedIn();
  const businesses = signedIn?.businesses ?? {};
  const me = signedIn?.userId ?? null;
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
    return (
      <TabPage title={title} back={back} topInset={top}>
        {state === "empty" ? (
          <NothingHere title="history.empty" body="history.emptyBody" />
        ) : (
          <HistoryNote
            state={state}
            loading="history.loading"
            failed="history.failed"
            onRetry={history.retry}
          />
        )}
      </TabPage>
    );
  }
  if (!ctx) return null;

  const tiles = history.numbers ? historyTiles(history.numbers) : [];
  // B314: a done row opens Past job for someone who sees every job.
  const rows = history.items.map((item) => ({
    ...historyRow(item, ctx.timeZone, me),
    route: historyRowRoute(item, businesses),
  }));
  const chips = [
    { id: "filters", label: t("history.filters"), on: isFiltered(filters) },
    { id: "closed", label: t("history.closed"), on: filters.closed },
  ];
  const onChip = (id: string) => {
    if (id === "closed") return setFilters({ ...filters, closed: !filters.closed });
    setPicked(filters);
    setSheetOpen(true);
  };
  const header = (
    <View style={styles.top}>
      {tiles.length > 0 ? <StatStrip items={tiles} /> : null}
      <FilterChips label={t("history.filterTitle")} chips={chips} onPress={onChip} />
      <View style={styles.count}>
        <FormNote>{historyHeader(history.first?.totals ?? [])}</FormNote>
        <Button
          variant="secondary"
          size="sm"
          disabled={!exportButtonOn(history.first)}
          onPress={() => startExport("new")}
        >
          {t("history.export")}
        </Button>
      </View>
    </View>
  );

  return (
    <TabPage
      title={monthTitle(ctx.month)}
      {...(subtitle && { subtitle })}
      back={back}
      topInset={top}
    >
      <FlatList
        data={rows}
        keyExtractor={(row) => row.id}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingBottom: bottom + tokens.space[6] }}
        onEndReached={() => {
          if (history.list.hasNextPage && !history.list.isFetchingNextPage) {
            void history.list.fetchNextPage();
          }
        }}
        ListFooterComponent={
          <View style={styles.end}>
            <FormNote>
              {t(history.list.isFetchingNextPage ? "history.loadMore" : "history.exportNote")}
            </FormNote>
          </View>
        }
        renderItem={({ item, index }) => {
          const { route } = item;
          return (
            <CardPart isFirst={index === 0} isLast={index === rows.length - 1}>
              <ListRow
                title={item.title}
                line={item.subtitle}
                {...(item.amount && { amount: item.amount })}
                {...(route && { onPress: () => router.push(route) })}
              />
            </CardPart>
          );
        }}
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

/** Exporting, offline or failed; Try again keeps the queue id (B302). */
function ExportStateScreen({
  state,
  errorCode,
  back,
  onTryAgain,
}: {
  state: "exporting" | "offline" | "failed";
  errorCode: string | null;
  back: ReturnType<typeof usePageBack>;
  onTryAgain: () => void;
}) {
  const { top } = useSafeAreaInsets();
  return (
    <TabPage title={t("history.exportTitle")} back={back} topInset={top}>
      {state === "failed" ? (
        <ReadNote
          isError
          text={t("history.exportFailed")}
          line={exportFailedWords(errorCode).body}
          retry={{ label: t("history.retry"), onPress: onTryAgain }}
        />
      ) : (
        <HistoryNote
          state={state === "exporting" ? "loading" : "offline"}
          loading="history.exporting"
          failed="history.exportFailed"
          onRetry={onTryAgain}
        />
      )}
    </TabPage>
  );
}

const styles = StyleSheet.create({
  // Large text: the button goes under the words.
  count: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: tokens.space[2],
  },
  top: { gap: tokens.space[4], paddingBottom: tokens.space[3] },
  end: { paddingTop: tokens.space[3] },
});

// Jobs tab (design search-and-filters-shared Jobs / Filtered and states-search-and-filters): the
// search box, the Filters chip and one chip per pick, "N jobs · $X total", and the job rows.
// Rendered as TabScreen children, so the tab title and Customers link stay the shell's.
import type { BusinessActions } from "@jovi/shared";
import {
  LegacyButton as Button,
  colors,
  radius,
  StateCard,
  type StateCardTone,
  space,
  textStyles,
} from "@jovi/ui";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { type TextKey, t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { useTabBarRoom } from "../../shell";
import { jobRoute } from "../../tech-job";
import { whoTakesItRoute } from "../../who-takes-it";
import { FilterSheet } from "../components/FilterSheet";
import { SavedSetsSheet } from "../components/SavedSetsSheet";
import { SearchBox } from "../components/SearchBox";
import { useFilterSheet } from "../hooks/use-filter-sheet";
import { useJobsList } from "../hooks/use-jobs-list";
import { useSavedSets } from "../hooks/use-saved-sets";
import {
  clearAll,
  filtersChip,
  type JobsListState,
  jobRow,
  jobRowRoute,
  jobsBusiness,
  jobsLine,
  noPicks,
  pickChips,
  pickSet,
  pressSaveCurrent,
  pressShow,
  runStateAction,
  type SearchPicks,
  savedSetsView,
  saveToggle,
  showButtonLabel,
  stateCard,
} from "../search";
import { createSearchBox } from "../search-box";

// Each state's card fill and its second line (the title and button come from stateCard).
const looks: Record<
  Exclude<JobsListState, "ready">,
  { tone: StateCardTone; body: TextKey | null }
> = {
  loading: { tone: "neutral", body: null },
  empty: { tone: "neutral", body: "search.emptyBody" },
  failed: { tone: "danger", body: "search.failedBody" },
  offline: { tone: "warning", body: "search.offlineBody" },
};

/** The Saved sets sheet opens from the bookmark on the tab's title row, so the tab holds `setsOpen`. */
export function JobsList({
  setsOpen,
  onSetsClose,
}: {
  setsOpen: boolean;
  onSetsClose: () => void;
}) {
  const signedIn = useSignedIn();
  const businessId = signedIn ? jobsBusiness(signedIn.businesses) : null;
  if (!signedIn || !businessId) return null;
  return (
    <Jobs
      businessId={businessId}
      userId={signedIn.userId}
      businesses={signedIn.businesses}
      setsOpen={setsOpen}
      onSetsClose={onSetsClose}
    />
  );
}

function Jobs({
  businessId,
  userId,
  businesses,
  setsOpen,
  onSetsClose,
}: {
  businessId: string;
  userId: string;
  businesses: BusinessActions;
  setsOpen: boolean;
  onSetsClose: () => void;
}) {
  const actions = businesses[businessId] ?? [];
  const router = useRouter();
  const room = useTabBarRoom();
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [picks, setPicks] = useState<SearchPicks>(noPicks);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [draft, setDraft] = useState<SearchPicks>(picks);
  const [saveOn, setSaveOn] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [setsMessage, setSetsMessage] = useState<string | null>(null);
  // The ref stops a second tap before the re-render; the state disables the button.
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const box = useMemo(() => createSearchBox({ onQuery: (next) => setQ(next ?? "") }), []);
  useEffect(() => () => box.stop(), [box]);

  const jobs = useJobsList(businessId, picks, q);
  const sheet = useFilterSheet(jobs.ctx, draft, q, actions, sheetOpen);
  const sets = useSavedSets(jobs.ctx, actions, setsOpen);
  const { ctx, state } = jobs;
  // A new opening starts without the last failure's message.
  useEffect(() => {
    if (setsOpen) setSetsMessage(null);
  }, [setsOpen]);

  const openSheet = () => {
    setDraft(picks);
    setSaveOn(false);
    setMessage(null);
    setSheetOpen(true);
  };
  const clear = () => {
    const cleared = clearAll();
    box.stop();
    setPicks(cleared.picks);
    setTyped(cleared.q);
    setQ(cleared.q);
  };
  const show = async () => {
    if (!ctx) return;
    const shown = await pressShow({
      ctx,
      picks: draft,
      saveOn,
      savedSets: sheet.savedSets,
      save: sheet.save,
      apply: setPicks,
    });
    setMessage(shown.message);
    // A failed save keeps the sheet open to say so; the list behind already shows the picks.
    if (shown.message === null) setSheetOpen(false);
  };

  const pick = (id: string) => {
    const set = sets.savedSets.find((one) => one.id === id);
    if (!set) return;
    setPicks(pickSet(set, sets.techs, q).picks);
    onSetsClose();
  };
  const saveCurrent = async () => {
    if (!ctx || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const shown = await pressSaveCurrent({ ctx, picks, save: sets.save });
      setSetsMessage(shown.message);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const top = (
    <View style={styles.top}>
      <SearchBox
        value={typed}
        onChange={(text) => {
          setTyped(text);
          box.type(text);
        }}
      />
      <View style={styles.chips}>
        <Chip label={filtersChip(picks)} on={false} onPress={openSheet} />
        {ctx
          ? pickChips(picks, ctx).map((label) => (
              <Chip key={label} label={label} on onPress={openSheet} />
            ))
          : null}
      </View>
    </View>
  );

  const sheetView = ctx ? (
    <>
      <SavedSetsSheet
        open={setsOpen}
        view={savedSetsView(sets.savedSets, picks, sets.techs, saving)}
        message={setsMessage}
        onPick={pick}
        onSave={() => void saveCurrent()}
        onClose={onSetsClose}
      />
      <FilterSheet
        open={sheetOpen}
        today={ctx.today}
        picks={draft}
        techs={sheet.techs}
        showLabel={sheet.totals ? showButtonLabel(sheet.totals, businessId) : t("search.filters")}
        toggle={saveToggle(draft, sheet.savedSets)}
        saveOn={saveOn}
        message={message}
        onChange={(next) => {
          setDraft(next);
          setMessage(null);
        }}
        onSaveOn={setSaveOn}
        onShow={() => void show()}
        onClose={() => setSheetOpen(false)}
      />
    </>
  ) : null;

  if (state !== "ready") {
    const card = stateCard(state);
    return (
      <View style={styles.screen}>
        <ScrollView
          contentContainerStyle={[styles.top, { paddingBottom: room + space.sm }]}
          keyboardShouldPersistTaps="handled"
        >
          {top}
          <StateCard
            tone={looks[state].tone}
            title={card.title}
            body={looks[state].body ? t(looks[state].body) : null}
            action={
              card.action
                ? {
                    label: card.action.label,
                    variant: "accent",
                    onPress: () => runStateAction(card.action, { refetch: jobs.refetch, clear }),
                  }
                : null
            }
          />
        </ScrollView>
        {sheetView}
      </View>
    );
  }

  const line = jobsLine(jobs.first?.totals ?? [], businessId);
  const rows = ctx
    ? jobs.items.map((item) => ({
        ...jobRow(item, ctx.timeZone),
        opens: jobRowRoute(item, actions, businessId, { userId, jobRoute }),
        assigns: whoTakesItRoute(item, businessId, businesses),
      }))
    : [];
  return (
    <View style={styles.screen}>
      <FlatList
        data={rows}
        keyExtractor={(row) => row.id}
        ListHeaderComponent={
          <View style={styles.top}>
            {top}
            <View style={styles.line}>
              <Text style={styles.headline}>{line.jobs}</Text>
              <Text style={styles.muted}>{line.total}</Text>
            </View>
          </View>
        }
        contentContainerStyle={[styles.content, { paddingBottom: room + space.sm }]}
        onEndReached={() => {
          if (jobs.list.hasNextPage && !jobs.list.isFetchingNextPage) {
            void jobs.list.fetchNextPage();
          }
        }}
        ListFooterComponent={
          jobs.list.isFetchingNextPage ? (
            <Text style={styles.muted}>{t("search.loadMore")}</Text>
          ) : undefined
        }
        renderItem={({ item }) => {
          const { assigns } = item;
          return (
            <View style={styles.row}>
              <Pressable
                style={styles.rowPress}
                accessible
                accessibilityRole={item.opens ? "button" : undefined}
                disabled={!item.opens}
                onPress={() => {
                  if (item.opens) router.push(item.opens);
                }}
              >
                <View style={styles.rowText}>
                  <Text style={styles.headline} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={styles.muted} numberOfLines={1}>
                    {item.subtitle}
                  </Text>
                </View>
                <Text style={styles.headline}>{item.amount}</Text>
              </Pressable>
              {assigns ? (
                <View style={styles.rowEnd}>
                  <Button
                    variant="tinted"
                    size="medium"
                    label={t("whoTakesIt.assign")}
                    accessibilityLabel={t("whoTakesIt.assignJob", { job: item.title })}
                    onPress={() => router.push(assigns)}
                  />
                </View>
              ) : null}
            </View>
          );
        }}
      />
      {sheetView}
    </View>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[styles.chip, on && styles.chipOn]}
    >
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, gap: space.md },
  content: { gap: space.sm },
  top: { gap: space.md },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  chip: {
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
  },
  chipOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  chipText: { ...textStyles.callout, color: colors.ink },
  chipTextOn: { color: colors.accent },
  line: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  // Beside Assign, not around it: a button in a button can't be reached by a screen reader.
  rowPress: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.md,
  },
  rowEnd: { paddingEnd: space.md },
  rowText: { flex: 1, gap: space.xs },
  headline: { ...textStyles.headline, color: colors.ink },
  muted: { ...textStyles.callout, color: colors.inkMuted },
});

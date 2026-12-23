// Jobs tab (design/v4/calendar-customers/phone-jobs.png, B505): the search box, the chips, then the
// groups of the owner's jobs or a tech's own list. What it says and asks is in jobs-tab.ts and search.ts.
// Rendered as TabScreen children, so the tab title and Customers link stay the shell's.
import type { BusinessActions } from "@jovi/shared";
import {
  colors,
  FilterChips,
  FormNote,
  StateCard,
  type StateCardTone,
  space,
  textStyles,
} from "@jovi/ui";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Linking, Platform, StyleSheet, Text, View } from "react-native";
import { type TextKey, t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { sheetHandoff, useTabBarRoom } from "../../shell";
import { jobRoute } from "../../tech-job";
import { FilterSheet } from "../components/FilterSheet";
import { JobGroup } from "../components/JobGroup";
import { SavedSetsSheet } from "../components/SavedSetsSheet";
import { SearchBox } from "../components/SearchBox";
import { useFilterSheet } from "../hooks/use-filter-sheet";
import { useJobsList } from "../hooks/use-jobs-list";
import { useSavedSets } from "../hooks/use-saved-sets";
import {
  allowedFilters,
  applyPicks,
  emptyCard,
  isQuickChip,
  type JobRowGroup,
  jobGroups,
  jobsChips,
  noFilters,
  ownRows,
  pressChip,
  type RowButton,
  type TabFilters,
  tableTotals,
} from "../jobs-tab";
import {
  type JobsListState,
  jobsBusiness,
  jobsLine,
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

export function JobsList() {
  const signedIn = useSignedIn();
  const businessId = signedIn ? jobsBusiness(signedIn.businesses) : null;
  if (!signedIn || !businessId) return null;
  // Another person or business starts new: no search text or picks of the last one.
  return (
    <Jobs
      key={`${signedIn.userId}/${businessId}`}
      businessId={businessId}
      userId={signedIn.userId}
      businesses={signedIn.businesses}
    />
  );
}

function Jobs({
  businessId,
  userId,
  businesses,
}: {
  businessId: string;
  userId: string;
  businesses: BusinessActions;
}) {
  const actions = businesses[businessId] ?? [];
  const router = useRouter();
  const room = useTabBarRoom();
  const [typed, setTyped] = useState("");
  const [picked, setFilters] = useState<TabFilters>(noFilters);
  const filters = allowedFilters(businesses, businessId, picked);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [draft, setDraft] = useState<SearchPicks>(filters.picks);
  const [saveOn, setSaveOn] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [setsOpen, setSetsOpen] = useState(false);
  const [setsMessage, setSetsMessage] = useState<string | null>(null);
  const [callFailed, setCallFailed] = useState(false);
  // The ref stops a second tap before the re-render; the state disables the button.
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const handoff = useRef(sheetHandoff<"sets">(Platform.OS)).current;
  const box = useMemo(
    () => createSearchBox({ onQuery: (q = "") => setFilters((now) => ({ ...now, q })) }),
    [],
  );
  useEffect(() => () => box.stop(), [box]);

  const jobs = useJobsList(businessId, businesses, filters);
  const sheet = useFilterSheet(jobs.ctx, draft, filters.q, actions, sheetOpen);
  const sets = useSavedSets(jobs.ctx, actions, setsOpen);
  const { ctx, state } = jobs;

  const openSheet = () => {
    setDraft(filters.picks);
    setSaveOn(false);
    setMessage(null);
    setSheetOpen(true);
  };
  const openSets = () => {
    // A new opening starts without the last failure's message.
    setSetsMessage(null);
    setSetsOpen(true);
  };
  const clear = () => {
    box.stop();
    setTyped("");
    setFilters(noFilters());
  };
  const show = async () => {
    if (!ctx) return;
    const shown = await pressShow({
      ctx,
      picks: draft,
      saveOn,
      savedSets: sheet.savedSets,
      save: sheet.save,
      apply: (picks) => setFilters((now) => applyPicks(now, picks)),
    });
    setMessage(shown.message);
    // A failed save keeps the sheet open to say so; the list behind already shows the picks.
    if (shown.message === null) setSheetOpen(false);
  };

  const pick = (id: string) => {
    const set = sets.savedSets.find((one) => one.id === id);
    if (!set) return;
    setFilters((now) => applyPicks(now, pickSet(set, sets.techs, now.q).picks));
    setSetsOpen(false);
  };
  const saveCurrent = async () => {
    if (!ctx || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const shown = await pressSaveCurrent({ ctx, picks: filters.picks, save: sets.save });
      setSetsMessage(shown.message);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  const pressButton = (button: RowButton) => {
    setCallFailed(false);
    if (button.kind === "assign") router.push(button.route);
    else Linking.openURL(button.url).catch(() => setCallFailed(true));
  };

  const view = { now: jobs.readAt, businessId, businesses, me: { userId, jobRoute } };
  let groups: JobRowGroup[] = [];
  let line: { jobs: string; total: string } | null = null;
  if (state === "ready" && jobs.table) {
    groups = jobGroups(jobs.table, view);
    line = tableTotals(jobs.table, filters);
  } else if (state === "ready" && jobs.own && ctx) {
    groups = [{ id: "own", rows: ownRows(jobs.own.items, { ...view, timeZone: ctx.timeZone }) }];
    line = jobsLine(jobs.own.totals, businessId);
  }

  return (
    <View style={styles.screen}>
      {/* One list for every state, so the search box keeps its keyboard while an answer loads. */}
      <FlatList
        style={styles.list}
        data={groups}
        keyExtractor={(group) => group.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: room + space.sm }]}
        ListHeaderComponent={
          <View style={styles.top}>
            <SearchBox
              value={typed}
              onChange={(text) => {
                setTyped(text);
                box.type(text);
              }}
            />
            {ctx ? (
              <FilterChips
                label={t("search.chips")}
                chips={jobsChips(ctx, businesses, filters, jobs.table?.needsYouJobs)}
                onPress={(id) =>
                  isQuickChip(id) ? setFilters(pressChip(id, filters)) : openSheet()
                }
              />
            ) : null}
            {callFailed ? <FormNote tone="error">{t("search.callFailed")}</FormNote> : null}
            {line ? (
              <View style={styles.line}>
                <Text style={styles.headline}>{line.jobs}</Text>
                <Text style={styles.muted}>{line.total}</Text>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          state === "ready" ? undefined : (
            <ListState state={state} filters={filters} refetch={jobs.refetch} clear={clear} />
          )
        }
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
        renderItem={({ item }) => (
          <JobGroup
            group={item}
            onOpen={(row) => {
              if (row.opens) router.push(row.opens);
            }}
            onButton={pressButton}
          />
        )}
      />
      {ctx ? (
        <>
          <SavedSetsSheet
            open={setsOpen}
            view={savedSetsView(sets.savedSets, filters.picks, sets.techs, saving)}
            message={setsMessage}
            onPick={pick}
            onSave={() => void saveCurrent()}
            onClose={() => setSetsOpen(false)}
          />
          <FilterSheet
            open={sheetOpen}
            today={ctx.today}
            picks={draft}
            techs={sheet.techs}
            showLabel={
              sheet.totals ? showButtonLabel(sheet.totals, businessId) : t("search.filters")
            }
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
            onSavedSets={() => {
              setSheetOpen(false);
              handoff.hand("sets", openSets);
            }}
            onDismiss={() => handoff.dismissed(openSets)}
          />
        </>
      ) : null}
    </View>
  );
}

/** Loading, empty, failed or offline: a card in the list's place. */
function ListState({
  state,
  filters,
  refetch,
  clear,
}: {
  state: Exclude<JobsListState, "ready">;
  filters: TabFilters;
  refetch: () => void;
  clear: () => void;
}) {
  const { title, action } = state === "empty" ? emptyCard(filters) : stateCard(state);
  const { tone, body } = looks[state];
  // An empty list with nothing to clear has no second line.
  const second = state === "empty" && !action ? null : body;
  return (
    <StateCard
      inline
      tone={tone}
      title={title}
      body={second ? t(second) : null}
      action={
        action && {
          label: action.label,
          variant: "accent",
          onPress: () => runStateAction(action, { refetch, clear }),
        }
      }
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  // Out to the page's edges, so the chips run off them and a card keeps its shadow.
  list: { marginHorizontal: -space.lg },
  content: { gap: space.lg, paddingHorizontal: space.lg },
  top: { gap: space.md },
  line: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "baseline",
  },
  headline: { ...textStyles.headline, color: colors.ink },
  muted: { ...textStyles.callout, color: colors.inkMuted },
});

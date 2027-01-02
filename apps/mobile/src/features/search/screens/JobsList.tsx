// Jobs tab (design/v4/calendar-customers/phone-jobs.png, B505): the search box, the chips, then the
// groups of the owner's jobs or a tech's own list. What it says and asks is in jobs-tab.ts and search.ts.
// Rendered as TabScreen children: the list starts with the shell's title.

import type { BusinessActions } from "@jovi/shared";
import { tokens } from "@jovi/shared";
import {
  closeSwipedRow,
  FilterChips,
  FormNote,
  NewGroups,
  space,
  themed,
  useWordsBack,
} from "@jovi/ui";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Linking, Platform, Text, View } from "react-native";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { customerCallUrl } from "../../call-customer";
import { MarkPaidCheck, type PaidNote } from "../../invoices";
import { jobsBusiness, UNPAID_VIEW } from "../../job-routes";
import { MarkJobPaid } from "../../not-paid";
import { sheetHandoff, useTabHead } from "../../shell";
import { FilterSheet } from "../components/FilterSheet";
import { JobGroup } from "../components/JobGroup";
import { ListState } from "../components/ListState";
import { SavedSetsSheet } from "../components/SavedSetsSheet";
import { SearchBox } from "../components/SearchBox";
import { useFilterSheet } from "../hooks/use-filter-sheet";
import { useJobGroups } from "../hooks/use-job-groups";
import { useJobsList } from "../hooks/use-jobs-list";
import { usePaidCheck } from "../hooks/use-paid-check";
import { useSavedSets } from "../hooks/use-saved-sets";
import {
  allowedFilters,
  applyPicks,
  canCloseDone,
  isQuickChip,
  isQuiet,
  type JobRow,
  type JobRowGroup,
  jobsChips,
  newJobsChips,
  noFilters,
  ownTotals,
  pressChip,
  type RowButton,
  type RowSwipe,
  type TabFilters,
  tableTotals,
} from "../jobs-tab";
import {
  pickSet,
  pressSaveCurrent,
  pressShow,
  type SearchPicks,
  savedSetsView,
  saveToggle,
  showButtonLabel,
} from "../search";
import { createSearchBox } from "../search-box";

export function JobsList() {
  const signedIn = useSignedIn();
  const businessId = signedIn ? jobsBusiness(signedIn.businesses) : null;
  const { head } = useTabHead();
  const isNewLook = useIsNewLook();
  if (!signedIn || !businessId) return <View style={{ paddingHorizontal: space.lg }}>{head}</View>;
  // Another person or business starts new: no search text or picks of the last one.
  const list = (
    <Jobs
      key={`${signedIn.userId}/${businessId}`}
      businessId={businessId}
      userId={signedIn.userId}
      businesses={signedIn.businesses}
    />
  );
  return isNewLook ? <NewGroups>{list}</NewGroups> : list;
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
  const styles = useStyles();
  const isNewLook = useIsNewLook();
  const actions = businesses[businessId] ?? [];
  const router = useRouter();
  const chipsOf = isNewLook ? newJobsChips : jobsChips;
  const { head, onScroll, endRoom } = useTabHead();
  const wordsBack = useWordsBack();
  const [typed, setTyped] = useState("");
  const [picked, setPicked] = useState<TabFilters>(noFilters);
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
    () => createSearchBox({ onQuery: (q = "") => setPicked((now) => ({ ...now, q })) }),
    [],
  );
  useEffect(() => () => box.stop(), [box]);

  const jobs = useJobsList(businessId, businesses, filters);
  const sheet = useFilterSheet(jobs.ctx, draft, filters.q, actions, sheetOpen);
  const sets = useSavedSets(jobs.ctx, actions, setsOpen);
  const { ctx, state } = jobs;
  const paid = usePaidCheck(jobs.refused !== undefined);
  /** Another list: what was said about the last one goes. */
  const setFilters: typeof setPicked = (next) => {
    paid.forget();
    setPicked(next);
  };

  const openSheet = () => {
    setDraft(filters.picks);
    setSaveOn(false);
    setMessage(null);
    setSheetOpen(true);
  };
  /** From the filter sheet, so what is picked there is what gets saved, shown or not yet. */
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
  const { view: opened } = useLocalSearchParams<{ view?: string }>();
  const showUnpaid = useRef(() => undefined as void);
  showUnpaid.current = () => {
    clear();
    setFilters(pressChip(UNPAID_VIEW, noFilters()));
    // Taken away, so the next Review on Today is a change again.
    router.setParams({ view: undefined });
  };
  useEffect(() => {
    if (opened === UNPAID_VIEW) showUnpaid.current();
  }, [opened]);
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
      const shown = await pressSaveCurrent({ ctx, picks: draft, save: sets.save });
      setSetsMessage(shown.message);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  const { show: showPaid } = paid;
  const pressButton = useCallback(
    (button: RowButton) => {
      setCallFailed(false);
      if (button.kind === "paid") showPaid(button.toPay);
      else if (button.kind === "assign") router.push(button.route);
      else Linking.openURL(button.url).catch(() => setCallFailed(true));
    },
    [router, showPaid],
  );
  const pressSwipe = useCallback(
    (swipe: RowSwipe) => {
      setCallFailed(false);
      if ("route" in swipe) return router.push(swipe.route);
      const number =
        "url" in swipe
          ? Promise.resolve(swipe.url)
          : customerCallUrl(swipe.callCustomerOf, businessId);
      number
        .then((url) => (url ? Linking.openURL(url) : setCallFailed(true)))
        .catch(() => setCallFailed(true));
    },
    [router, businessId],
  );
  const openRow = useCallback(
    (row: JobRow) => {
      if (row.opens) router.push(row.opens);
    },
    [router],
  );

  const isUnpaid = filters.quick === "unpaid";
  const groups = useJobGroups(jobs, { businessId, businesses, userId, isUnpaid });
  const { isClosed, toggle } = useDoneToday(groups, filters);
  const isOneGroup = isNewLook && isUnpaid;

  return (
    <View style={styles.screen}>
      {/* One list for every state, so the search box keeps its keyboard while an answer loads. */}
      <FlatList
        onScroll={onScroll}
        onScrollBeginDrag={closeSwipedRow}
        scrollEventThrottle={16}
        data={groups}
        keyExtractor={(group) => group.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: endRoom }]}
        ListHeaderComponent={
          <View style={styles.head}>
            {head}
            {isQuiet(state, typed, filters) ? null : (
              <View style={styles.top}>
                <SearchBox
                  value={typed}
                  onChange={(text) => {
                    setTyped(text);
                    paid.forget();
                    box.type(text);
                  }}
                />
                {ctx ? (
                  <FilterChips
                    label={t("search.chips")}
                    chips={chipsOf(ctx, businesses, filters, jobs.table?.needsYouJobs)}
                    onPress={(id) =>
                      isQuickChip(id) ? setFilters(pressChip(id, filters)) : openSheet()
                    }
                  />
                ) : null}
                {/* The one Not paid group of the new look has its sum in its title. */}
                <UnderChips
                  callFailed={callFailed}
                  note={paid.note}
                  line={isOneGroup ? null : totalsOf(jobs, businessId, filters)}
                />
              </View>
            )}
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
            <Text style={[styles.muted, wordsBack]}>{t("search.loadMore")}</Text>
          ) : undefined
        }
        renderItem={({ item }) => (
          <JobGroup
            group={item}
            isClosed={isClosed && item.isFinished === true}
            onToggle={toggle}
            onOpen={openRow}
            onButton={pressButton}
            onSwipe={pressSwipe}
          />
        )}
      />
      <PaidCheck businessId={businessId} paid={paid} />
      {ctx ? (
        <>
          <SavedSetsSheet
            open={setsOpen}
            view={savedSetsView(sets.readSets, draft, sets.techs, saving)}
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

/** How many jobs and how much money the list holds. Kept rows are of the old filters, and so are theirs. */
function totalsOf(
  { state, table, own, isHeld }: ReturnType<typeof useJobsList>,
  businessId: string,
  filters: TabFilters,
) {
  if (state !== "ready" || isHeld) return null;
  if (table) return tableTotals(table, filters);
  return own ? ownTotals(own.totals, businessId, filters) : null;
}

/** Whether Done today is one line: as it starts, until the person presses. A search shows what it found. */
function useDoneToday(groups: readonly JobRowGroup[], filters: TabFilters) {
  const [picked, setPicked] = useState<boolean | null>(null);
  const canClose = canCloseDone(groups, filters);
  const isClosed = canClose && (picked ?? true);
  const toggle = useCallback(() => setPicked(!isClosed), [isClosed]);
  return { isClosed, toggle: canClose ? toggle : null };
}

function PaidCheck({
  businessId,
  paid,
}: {
  businessId: string;
  paid: ReturnType<typeof usePaidCheck>;
}) {
  const { toPay } = paid;
  if (!toPay) return null;
  const shared = {
    businessId,
    canSend: true,
    onClose: (said: PaidNote | null) => paid.show(null, said),
  };
  return "job" in toPay ? (
    <MarkJobPaid {...shared} job={toPay.job} />
  ) : (
    <MarkPaidCheck {...shared} invoice={toPay.invoice} />
  );
}

/** Under the chips: a call that didn't start, how Mark paid went, and how many jobs and dollars the list holds. */
function UnderChips({
  callFailed,
  note,
  line,
}: {
  callFailed: boolean;
  note: PaidNote | null;
  line: { jobs: string; total: string } | null;
}) {
  const styles = useStyles();
  const back = useWordsBack();
  return (
    <>
      {callFailed ? <FormNote tone="error">{t("search.callFailed")}</FormNote> : null}
      {note ? (
        <FormNote announce tone={note.isError ? "error" : "neutral"}>
          {note.text}
        </FormNote>
      ) : null}
      {line ? (
        <View style={[styles.line, back]}>
          <Text style={styles.headline}>{line.jobs}</Text>
          <Text style={styles.muted}>{line.total}</Text>
        </View>
      ) : null}
    </>
  );
}

const useStyles = themed((colors) => ({
  screen: { flex: 1 },
  content: { gap: space.lg, paddingHorizontal: space.lg },
  head: { gap: space.lg },
  top: { gap: space.md },
  line: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "baseline",
  },
  headline: { ...tokens.text.body, fontWeight: "600", color: colors.text.primary },
  muted: { ...tokens.text.bodySmall, color: colors.text.tertiary },
}));

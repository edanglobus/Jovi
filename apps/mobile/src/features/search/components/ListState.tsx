// The Jobs list's place while it has no rows: a card, or the mascot on a page with nothing to show
// (design/v4/bax/phone-no-jobs.png, phone-no-internet.png, B541). Words in jobs-tab.ts and search.ts.
import { Button, EmptyState, StateCard, type StateCardTone } from "@jovi/ui";
import { type TextKey, t } from "../../../i18n";
import { Mascot } from "../../brand";
import { useNewJobAction } from "../../new-job";
import { emptyCard, type TabFilters } from "../jobs-tab";
import { type JobsListState, runStateAction, stateCard } from "../search";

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

/** The mascot's size on a page with nothing to show. */
const PICTURE = 220;

export function ListState({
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
  const newJob = useNewJobAction();
  const { title, action, pose } = state === "empty" ? emptyCard(filters) : stateCard(state);
  if (pose) {
    const isOffline = state === "offline";
    const quiet = newJob ? "search.noneBody" : "search.noneBodyTech";
    return (
      <EmptyState
        picture={<Mascot pose={pose} size={PICTURE} />}
        title={title}
        body={t(isOffline ? "search.offlineBody" : quiet)}
      >
        {action ? (
          <Button onPress={() => runStateAction(action, { refetch, clear })}>{action.label}</Button>
        ) : newJob ? (
          <Button icon="plus" onPress={newJob.onPress}>
            {t("newJob.title")}
          </Button>
        ) : null}
      </EmptyState>
    );
  }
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

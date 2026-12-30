// The Jobs list's place while it has no rows: a card, `NoJobs`, or the mascot with no internet
// (design/v4/bax/phone-no-internet.png, B541). Words in jobs-tab.ts and search.ts.
import { Button, EmptyState, StateCard, type StateCardTone } from "@jovi/ui";
import { type TextKey, t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { Mascot, ThingCard } from "../../brand";
import { NotLoaded, ReadNote } from "../../shell";
import { emptyCard, type TabFilters } from "../jobs-tab";
import { type JobsListState, runStateAction, stateCard } from "../search";
import { NoJobs } from "./NoJobs";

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

/** The mascot's size with no internet. */
const PICTURE = 220;

type Props = {
  state: Exclude<JobsListState, "ready">;
  filters: TabFilters;
  refetch: () => void;
  clear: () => void;
};

export function ListState(props: Props) {
  return useIsNewLook() ? <NewState {...props} /> : <OldState {...props} />;
}

/** B937, design/v4/servlex-look/11-empty-and-error.webp. */
function NewState({ state, filters, refetch, clear }: Props) {
  const isEmpty = state === "empty";
  const { title, action, pose, body } = isEmpty ? emptyCard(filters) : stateCard(state);
  if (state === "loading") return <ReadNote text={title} />;
  if (state === "failed") {
    return <NotLoaded what={t("notLoaded.jobs")} tab="jobs" onRetry={refetch} />;
  }
  if (!isEmpty) {
    return (
      <ReadNote
        text={title}
        line={t("search.offlineBody")}
        retry={{ label: t("search.retry"), onPress: refetch }}
      />
    );
  }
  if (pose) return <NoJobs words={title} />;
  // Nothing needs them, or everyone has paid: good news, not a search that missed.
  const isGood = !action || body !== undefined;
  return (
    <ThingCard
      thing={isGood ? "done" : "search"}
      title={title}
      body={body ?? (action ? t("search.emptyBody") : undefined)}
    >
      {action ? (
        <Button variant="secondary" onPress={clear}>
          {action.label}
        </Button>
      ) : null}
    </ThingCard>
  );
}

function OldState({ state, filters, refetch, clear }: Props) {
  const {
    title,
    action,
    pose,
    body: own,
  } = state === "empty" ? emptyCard(filters) : stateCard(state);
  if (pose && state === "empty") return <NoJobs words={title} />;
  if (pose) {
    return (
      <EmptyState
        picture={<Mascot pose={pose} size={PICTURE} />}
        title={title}
        body={t("search.offlineBody")}
      >
        {action ? (
          <Button onPress={() => runStateAction(action, { refetch, clear })}>{action.label}</Button>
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
      body={own ?? (second ? t(second) : null)}
      action={
        action && {
          label: action.label,
          onPress: () => runStateAction(action, { refetch, clear }),
        }
      }
    />
  );
}

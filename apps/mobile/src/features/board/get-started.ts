// The get started card on Today (B330): its words, what each step opens, when it is read and Hide.
// The API decides the steps and whether the card shows; the hook and component only draw this.
// Spec: agent-os/specs/2026-12-22-2301-get-started-card
import {
  type ApiClient,
  type ApiResult,
  type BusinessActions,
  codeOf,
  confirmGetStartedSetup,
  type GetStarted,
  type GetStartedStepKey,
  getGetStarted,
  getStartedNext,
  hideGetStarted,
  inLine,
  isGoneCode,
  type PermissionKey,
  showsMinutes,
  valueOrThrow,
} from "@jovi/shared";
import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { t } from "../../i18n";

type Api = Pick<ApiClient, "call">;

/** Steps change a few times in all, so not the board's 4 s. */
const REFRESH_MS = 60_000;

const keyOf = (businessId: string) => ["getStarted", businessId] as const;

/** Display only: the API checks every call. */
const may = (businesses: BusinessActions, businessId: string, action: PermissionKey): boolean =>
  businesses[businessId]?.includes(action) ?? false;

/** A hidden or finished card never comes back, and a refused read stays refused, during a visit. */
const isOver = (data: GetStarted | undefined, errorCode: string | null): boolean =>
  data?.show === false || isGoneCode(errorCode);

/** The checklist's read: only while Today is in front, again on each return and every minute. */
export const getStartedOptions = (
  api: Api,
  businessId: string,
  view: { focused: boolean; appActive: boolean; businesses: BusinessActions },
) =>
  queryOptions({
    queryKey: keyOf(businessId),
    queryFn: async () =>
      valueOrThrow(await api.call(getGetStarted, { query: { businessId, steps: "with_address" } })),
    enabled: ({ state }) =>
      view.focused &&
      view.appActive &&
      may(view.businesses, businessId, "business.manage") &&
      !isOver(state.data, codeOf(state.error)),
    refetchInterval: REFRESH_MS,
    // The app tries a failed read once more; a refused one stays refused.
    retry: (count, error) => count < 1 && !isGoneCode(codeOf(error)),
    staleTime: 0,
    // A new visit asks again.
    gcTime: 0,
  });

const STEPS: Record<
  GetStartedStepKey,
  { action: PermissionKey; href: (businessId: string) => string }
> = {
  job_types_and_split: { action: "team.manage", href: (id) => `/job-types/${id}` },
  add_address: { action: "business.manage", href: (id) => `/business/${id}/address` },
  invite_tech: { action: "team.manage", href: (id) => `/team/invite/${id}` },
  create_job: { action: "job.create", href: (id) => `/new-job?businessId=${id}` },
  close_job: { action: "job.view_all", href: () => "/jobs" },
  settle_up: { action: "balance.view_all", href: () => "/money" },
};

/** The card, or null: loading, failed with nothing read before, hidden, done or not theirs. */
export function getStartedView(
  read: { data: GetStarted | undefined; errorCode: string | null },
  businessId: string,
  businesses: BusinessActions,
) {
  const { data, errorCode } = read;
  if (!data || isOver(data, errorCode)) return null;
  if (!may(businesses, businessId, "business.manage")) return null;
  const { steps, doneCount } = data;
  const canOpen = (key: GetStartedStepKey) => may(businesses, businessId, STEPS[key].action);
  const next = getStartedNext(steps, canOpen);
  const progress = { value: doneCount, max: steps.length };
  return {
    title: t("getStarted.title"),
    line: t(showsMinutes(steps) ? "getStarted.lineMinutes" : "getStarted.line", {
      done: progress.value,
      total: progress.max,
    }),
    progress,
    hideLabel: t("getStarted.hide"),
    steps: steps.map(({ key, done }, index) => {
      const title = t(`getStarted.step.${key}`);
      return {
        key,
        number: index + 1,
        title,
        done,
        /** Read aloud: a struck line is not. */
        label: done ? t("getStarted.stepDone", { title }) : title,
        /** The one step with the Start button. */
        start:
          key === next
            ? { text: t("getStarted.start"), label: t("getStarted.startStep", { title }) }
            : null,
        /** Null: done, or not for this person. */
        opens: !done && canOpen(key) ? STEPS[key].href(businessId) : null,
      };
    }),
  };
}

type Card = NonNullable<ReturnType<typeof getStartedView>>;

/** The step the one line leads to; null: none of them is for this person. */
function nextOf(steps: Card["steps"]) {
  const next = steps.find(({ start }) => start) ?? steps.find(({ opens }) => opens);
  if (!next?.opens) return null;
  const { key, title, opens } = next;
  return { key, title, href: opens, line: t("firstDay.next", { step: inLine(title) }) };
}

/** The same steps in the new look (B937): every open one has its own button, and what it is about under it. */
export const firstSteps = ({ steps }: Card) => ({
  /** Not done yet. */
  toDo: steps.filter(({ done }) => !done).length,
  progress: { done: steps.filter(({ done }) => done).length, all: steps.length },
  next: nextOf(steps),
  hasOldJobs: steps.some(({ key, done }) => key === "create_job" && !done),
  rows: steps.map(({ key, title, done, label, opens }) => ({
    key,
    title,
    done,
    label,
    line: done ? undefined : t(`firstDay.line.${key}`),
    go: opens ? { text: t(`firstDay.go.${key}`), href: opens } : null,
  })),
});

/**
 * Opening the job types is the check (the web's setup counts Continue the same), so the step is done also when nothing
 * had to change. No answer: the step stays, and the next press asks again.
 */
export async function openedStep(api: Api, businessId: string, key: GetStartedStepKey) {
  if (key !== "job_types_and_split") return;
  await api.call(confirmGetStartedSetup, { body: { businessId } }).catch(() => undefined);
}

/** The card shows, or may once its first read is in. The mascot is on it, so nowhere else on Today. */
export const mayShowGetStarted = (
  read: { data: GetStarted | undefined; errorCode: string | null },
  businessId: string,
  businesses: BusinessActions,
): boolean =>
  read.data === undefined && read.errorCode === null
    ? may(businesses, businessId, "business.manage")
    : getStartedView(read, businessId, businesses) !== null;

export type HideOutcome =
  | { kind: "hidden" }
  /** A press is already on its way. */
  | { kind: "busy" }
  | { kind: "failed"; line: string };

/**
 * One card's Hide. Not a TanStack mutation (as cancelFlow), so nothing waits offline to be sent
 * later. The card goes when the API answers, not before.
 */
export function hideFlow({
  api,
  client,
  businessId,
}: {
  api: Api;
  client: QueryClient;
  businessId: string;
}) {
  const queryKey = keyOf(businessId);
  let busy = false;

  async function send(): Promise<HideOutcome> {
    const answer: ApiResult<GetStarted> = await api.call(hideGetStarted, { body: { businessId } });
    // Refused: the card is not theirs any more, so it goes too.
    if (!answer.ok && !isGoneCode(answer.error.code)) {
      return { kind: "failed", line: t("getStarted.hideFailed") };
    }
    // A read already on its way would bring the card back.
    await client.cancelQueries({ queryKey });
    client.setQueryData<GetStarted>(queryKey, (held) => held && { ...held, show: false });
    return { kind: "hidden" };
  }

  return {
    press: async (): Promise<HideOutcome> => {
      if (busy) return { kind: "busy" };
      busy = true;
      try {
        return await send();
      } catch {
        return { kind: "failed", line: t("getStarted.hideFailed") };
      } finally {
        busy = false;
      }
    },
  };
}

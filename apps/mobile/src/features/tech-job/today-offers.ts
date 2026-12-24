// Accept and Pass on Today's offer cards (B352). Each answer goes through offerFlow, with its fresh
// token rule (B395, B513), but no page opens: the card goes, and its words stay on Today. Nothing is
// kept to send later (F15).
import { type OfferView, onPersonLeaves } from "@jovi/shared";
import { errorMessage, t } from "../../i18n";
import { type AcceptOutcome, type DeclineOutcome, offlineText } from "./offer";
import { type OfferFlowDeps, offerFlow } from "./offer-press";

interface TodayOffersDeps extends Pick<OfferFlowDeps, "call" | "refreshSession" | "now"> {
  session: OfferFlowDeps["session"] & Parameters<typeof onPersonLeaves>[0];
  /** The job is theirs. */
  haptic: () => void;
  /** Reads the offers and the schedule again. */
  reread: () => void;
}

interface CardState {
  busy: boolean;
  /** Words on the card after an answer that did not get through. */
  problem: string | null;
}

const IDLE: CardState = { busy: false, problem: null };

// A job offered again after a Pass is a new card.
const keyOf = ({ businessId, jobId, sentAt }: OfferView) => `${businessId}.${jobId}.${sentAt}`;

// The offer page's own steps: a card has no page to leave and no job page to fill.
const NO_PAGE = {
  hold: { take: () => null },
  router: { canGoBack: () => false, back: () => undefined, replace: () => undefined },
  reread: () => undefined,
  saveWork: () => undefined,
  isFocused: () => true,
  leaveLater: () => undefined,
};

function lineOf({ kind }: AcceptOutcome | DeclineOutcome): string | null {
  if (kind === "taken") return t("techToday.taken");
  return kind === "gone" ? t("techJob.gone") : null;
}

function problemOf(outcome: AcceptOutcome | DeclineOutcome): string | null {
  const offline = offlineText(outcome);
  if (offline) return t(offline);
  return outcome.kind === "failed" ? errorMessage(outcome.error) : null;
}

export function createTodayOffers(deps: TodayOffersDeps) {
  const { call, refreshSession, session, now, haptic, reread } = deps;
  const answered = new Set<string>();
  const cards = new Map<string, CardState>();
  let line: string | null = null;
  /** Goes up when the person leaves: an answer from before says nothing to the next one. */
  let visit = 0;
  let version = 0;
  const listeners = new Set<() => void>();
  const tell = () => {
    version += 1;
    for (const listener of listeners) listener();
  };

  const stop = onPersonLeaves(session, () => {
    visit += 1;
    answered.clear();
    cards.clear();
    line = null;
    tell();
  });

  async function answer(
    offer: OfferView,
    send: (flow: ReturnType<typeof offerFlow>) => Promise<AcceptOutcome | DeclineOutcome>,
  ): Promise<void> {
    const key = keyOf(offer);
    if (cards.get(key)?.busy) return;
    const startedIn = visit;
    cards.set(key, { busy: true, problem: null });
    line = null;
    tell();
    const { businessId, jobId } = offer;
    const flow = offerFlow({ ...NO_PAGE, call, refreshSession, session, now, businessId, jobId });
    const outcome = await send(flow).catch(
      () => ({ kind: "failed", error: { code: "internal_error", message: "" } }) as const,
    );
    if (visit !== startedIn) return;
    const problem = problemOf(outcome);
    if (problem === null) {
      cards.delete(key);
      answered.add(key);
      line = lineOf(outcome);
      if (outcome.kind === "accepted") haptic();
      reread();
    } else {
      cards.set(key, { busy: false, problem });
    }
    tell();
  }

  return {
    accept: (offer: OfferView) => answer(offer, (flow) => flow.accept(offer.jobType)),
    pass: (offer: OfferView) => answer(offer, (flow) => flow.pass()),
    /** Without the answered ones, also while the list is read again. */
    shown: (offers: readonly OfferView[]) => offers.filter((offer) => !answered.has(keyOf(offer))),
    view: (offer: OfferView): CardState => cards.get(keyOf(offer)) ?? IDLE,
    /** What happened to the card that went. */
    line: () => line,
    clearLine: () => {
      if (line === null) return;
      line = null;
      tell();
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    /** Moves with every change, for `useSyncExternalStore`. */
    version: () => version,
    stop,
  };
}

export type TodayOffers = ReturnType<typeof createTodayOffers>;

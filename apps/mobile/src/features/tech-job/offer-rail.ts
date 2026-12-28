// A tech's offers side by side on Today in the new look (B900, design/v4/servlex-look/5-offers.webp). An
// answer goes through offerFlow, with its fresh token rule. New here: Undo for 5 seconds after yes and no, a
// job someone else took says so before it goes, and a no that waits is kept on the phone.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look
import { type OfferView, onPersonLeaves, undoAccept } from "@jovi/shared";
import { errorMessage, t } from "../../i18n";
import type { DeviceStorage } from "../auth";
import { timeText } from "../job-words";
import { offlineText } from "./offer";
import { type OfferFlowDeps, offerFlow } from "./offer-press";

const UNDO_MS = 5000;
/** A toast with nothing to press. */
const TOLD_MS = 4000;
export const TAKEN_MS = 3000;

interface RailDeps extends Pick<OfferFlowDeps, "call" | "refreshSession" | "now"> {
  session: OfferFlowDeps["session"] & Parameters<typeof onPersonLeaves>[0];
  userId: string;
  /** The job is theirs. */
  haptic: () => void;
  /** Reads the offers and the schedule again. */
  reread: () => void;
  /** The time zone of the offer's business. */
  zoneOf: (offer: OfferView) => string;
  storage: DeviceStorage;
}

export interface RailOffer {
  offer: OfferView;
  /** taken: someone else was first, and it goes by itself. lost: so was this tech's yes, and it waits for OK. */
  state: "open" | "taken" | "lost";
  /** The answer that is on its way. */
  busy: "accept" | null;
  /** Words on the card after an answer that did not get through. */
  problem: string | null;
  /** A finger is on it, so it does not go. */
  isHeld: boolean;
}

export interface RailToast {
  text: string;
  /** Null: nothing to press. */
  undo: "ready" | "sending" | null;
  /** The job is theirs. */
  isGoodNews?: boolean;
}

/** A job offered again is a new offer. */
const keyOf = ({ businessId, jobId, sentAt }: OfferView) => `${businessId}.${jobId}.${sentAt}`;
const isSameJob = (a: OfferView, b: OfferView) =>
  a.jobId === b.jobId && a.businessId === b.businessId;

/** For now first, then the soonest; the first sent of two at the same time. */
const bySoonest = (a: OfferView, b: OfferView) =>
  (a.scheduledAt ?? "").localeCompare(b.scheduledAt ?? "") || a.sentAt.localeCompare(b.sentAt);

/** The nos of one person that are not sent yet, by offer. */
const keptNosKey = (userId: string) => `offerNos.${userId}`;
export const forgetKeptNos = (storage: DeviceStorage, userId: string) =>
  storage.removeItem(keptNosKey(userId));

function keptNos(storage: DeviceStorage, userId: string) {
  const nos = new Set<string>();
  const key = keptNosKey(userId);
  // One after the other, so an older list never lands last.
  let writing: Promise<unknown> = Promise.resolve();
  let isClosed = false;
  const save = () => {
    if (isClosed) return;
    const list = JSON.stringify([...nos]);
    const isEmpty = nos.size === 0;
    writing = writing
      .then(() => (isEmpty ? storage.removeItem(key) : storage.setItem(key, list)))
      // Not kept: the no is still sent after 5 seconds.
      .catch(() => undefined);
  };
  return {
    async load() {
      try {
        const list: unknown = JSON.parse((await storage.getItem(key)) ?? "[]");
        if (Array.isArray(list)) for (const one of list) nos.add(String(one));
      } catch {
        // A list that can't be read is no list: those offers show again.
      }
    },
    has: (one: string) => nos.has(one),
    add(one: string) {
      nos.add(one);
      save();
    },
    /** The person left: their list stays on the phone as it is, and nothing here is theirs any more. */
    close() {
      isClosed = true;
      nos.clear();
    },
    /** Only the ones `isKept` says stay. */
    keep(isKept: (one: string) => boolean) {
      const gone = [...nos].filter((one) => !isKept(one));
      if (gone.length === 0) return;
      for (const one of gone) nos.delete(one);
      save();
    },
  };
}

// The offer page's own steps: a card has no page to leave and no job page to fill.
const NO_PAGE = {
  hold: { take: () => null },
  router: { canGoBack: () => false, back: () => undefined, replace: () => undefined },
  reread: () => undefined,
  saveWork: () => undefined,
  isFocused: () => true,
  leaveLater: () => undefined,
};

const FAILED = { kind: "failed", error: { code: "internal_error", message: "" } } as const;

type Timer = ReturnType<typeof setTimeout>;
type Undoable = { offer: OfferView; was: "yes" | "no" };

export function createOfferRail(deps: RailDeps) {
  const { call, refreshSession, session, now, haptic, reread, storage, userId, zoneOf } = deps;
  const nos = keptNos(storage, userId);
  const loaded = nos.load();
  let isLoaded = false;
  let cards: RailOffer[] = [];
  /** Answered here: a list read before the answer still has them. */
  const answered = new Set<string>();
  /** Nos on their way. */
  const sending = new Set<string>();
  /** Left the list, and the API is asked why. */
  const asking = new Set<string>();
  /** The ones that go by themselves: when, or how long is left while a finger is on it. */
  const leaving = new Map<string, { timer: Timer; until: number } | { remaining: number }>();
  /** Under a finger now. */
  const held = new Set<string>();
  let isRead = false;
  let toast: RailToast | null = null;
  let undoable: Undoable | null = null;
  let toastTimer: Timer | undefined;
  let isStopped = false;
  let version = 0;
  const listeners = new Set<() => void>();
  const tell = () => {
    version += 1;
    for (const listener of listeners) listener();
  };

  const cardOf = (offer: OfferView) => cards.find((card) => keyOf(card.offer) === keyOf(offer));
  function patch(offer: OfferView, change: Partial<RailOffer>) {
    cards = cards.map((card) =>
      keyOf(card.offer) === keyOf(offer) ? { ...card, ...change } : card,
    );
    tell();
  }
  function stopLeaving(offer: OfferView) {
    const one = leaving.get(keyOf(offer));
    if (one && "timer" in one) clearTimeout(one.timer);
    leaving.delete(keyOf(offer));
  }
  function drop(offer: OfferView) {
    stopLeaving(offer);
    cards = cards.filter((card) => keyOf(card.offer) !== keyOf(offer));
    tell();
  }
  function put(offer: OfferView, problem: string | null = null) {
    answered.delete(keyOf(offer));
    const others = cards.filter((card) => !isSameJob(card.offer, offer));
    cards = [...others, { offer, state: "open" as const, busy: null, problem, isHeld: false }].sort(
      (a, b) => bySoonest(a.offer, b.offer),
    );
    tell();
  }

  const flowOf = ({ businessId, jobId }: OfferView) =>
    offerFlow({ ...NO_PAGE, call, refreshSession, session, now, businessId, jobId });

  async function sendNo(offer: OfferView): Promise<void> {
    const key = keyOf(offer);
    if (sending.has(key)) return;
    sending.add(key);
    const outcome = await flowOf(offer)
      .pass()
      .catch(() => FAILED);
    sending.delete(key);
    // No network: it is still kept, and the next read of the offers sends it.
    if (isStopped || outcome.kind === "offline") return;
    nos.keep((one) => one !== key);
    if (outcome.kind === "failed") put(offer, errorMessage(outcome.error));
    else reread();
  }

  /** The time to undo is over, or something newer takes the toast's place. */
  function endUndo() {
    const last = undoable;
    undoable = null;
    if (last?.was === "no") void sendNo(last.offer);
  }

  function show(next: RailToast | null, of: Undoable | null = null, ms = UNDO_MS) {
    clearTimeout(toastTimer);
    toast = next;
    undoable = of;
    tell();
    if (!next || next.undo === "sending") return;
    toastTimer = setTimeout(() => {
      endUndo();
      show(null);
    }, ms);
  }

  function showYours(offer: OfferView) {
    endUndo();
    haptic();
    const at = offer.scheduledAt;
    const text = at
      ? t("offers.yours", { time: timeText(at, zoneOf(offer)) })
      : t("offers.yoursNow");
    show({ text, undo: "ready", isGoodNews: true }, { offer, was: "yes" });
  }

  function leaveIn(offer: OfferView, ms: number) {
    stopLeaving(offer);
    leaving.set(keyOf(offer), { timer: setTimeout(() => drop(offer), ms), until: now() + ms });
  }

  function showTaken(offer: OfferView) {
    const isHeld = held.has(keyOf(offer));
    if (isHeld) leaving.set(keyOf(offer), { remaining: TAKEN_MS });
    else leaveIn(offer, TAKEN_MS);
    patch(offer, { state: "taken", isHeld });
  }

  /** An open offer left the list without an answer from here: say so when someone else has the job. */
  async function askWhy(offer: OfferView): Promise<void> {
    const key = keyOf(offer);
    if (asking.has(key)) return;
    asking.add(key);
    const answer = await flowOf(offer)
      .read()
      .catch(() => null);
    asking.delete(key);
    const card = cardOf(offer);
    // Answered here, or in the list again, while it was asked.
    if (isStopped || !card || card.busy || card.state !== "open") return;
    const state = answer?.ok ? answer.value.offer.state : null;
    // The list was older than the offer.
    if (state === "open") return;
    if (state === "accepted" && card.problem !== null) {
      // Their yes got through, only its answer was lost.
      drop(offer);
      showYours(offer);
      return reread();
    }
    if (state === "taken") showTaken(offer);
    else drop(offer);
  }

  /** The nos from before that are still for an offer in the list. */
  function sendKept(offers: readonly OfferView[]) {
    const isInList = (key: string) => offers.some((offer) => keyOf(offer) === key);
    const waits = undoable?.was === "no" ? keyOf(undoable.offer) : null;
    // Taken, or offered again since: that no says nothing any more.
    nos.keep((one) => one === waits || isInList(one));
    for (const offer of offers) {
      const key = keyOf(offer);
      if (nos.has(key) && key !== waits) void sendNo(offer);
    }
  }

  function take(offers: readonly OfferView[]) {
    isRead = true;
    sendKept(offers);
    const open = offers.filter((offer) => !answered.has(keyOf(offer)) && !nos.has(keyOf(offer)));
    const left = cards.filter(({ offer }) => !open.some((one) => isSameJob(one, offer)));
    cards = [
      ...open.map(
        (offer): RailOffer => ({
          state: "open",
          busy: cardOf(offer)?.busy ?? null,
          problem: cardOf(offer)?.problem ?? null,
          isHeld: false,
          offer,
        }),
      ),
      ...left,
    ].sort((a, b) => bySoonest(a.offer, b.offer));
    for (const offer of open) stopLeaving(offer);
    tell();
    for (const card of left) {
      if (card.state === "open" && card.busy === null) void askWhy(card.offer);
    }
  }

  function forget() {
    clearTimeout(toastTimer);
    for (const one of leaving.values()) if ("timer" in one) clearTimeout(one.timer);
    leaving.clear();
    held.clear();
    answered.clear();
    cards = [];
    toast = null;
    undoable = null;
    nos.close();
    isStopped = true;
    tell();
  }
  const stopWatching = onPersonLeaves(session, forget);

  async function undoYes(offer: OfferView): Promise<void> {
    const mine: Undoable = { offer, was: "yes" };
    show({ text: "", ...toast, undo: "sending" }, mine);
    const { businessId, jobId } = offer;
    const answer = await call(undoAccept, { params: { jobId }, body: { businessId } });
    if (isStopped) return;
    // They answered another offer meanwhile: that toast and its Undo stay.
    const isShown = undoable === mine;
    if (answer.ok) {
      if (isShown) show(null);
      put(answer.value.offer);
      return reread();
    }
    if (!isShown) return;
    const { code } = answer.error;
    if (code === "service_unavailable") {
      return show({ text: t("newJob.offline.short"), undo: "ready" }, { offer, was: "yes" });
    }
    const text = code === "undo_too_late" ? t("offers.undoTooLate") : errorMessage(answer.error);
    show({ text, undo: null }, null, TOLD_MS);
  }

  return {
    /** Each time the offers are read. */
    see(offers: readonly OfferView[]): void {
      if (isStopped) return;
      if (isLoaded) take(offers);
      else {
        void loaded.then(() => {
          isLoaded = true;
          if (!isStopped) take(offers);
        });
      }
    },
    /** False until the first read is shown, so nobody takes "none yet" for "none". */
    isRead: () => isRead,
    shown: (): readonly RailOffer[] => cards,
    async accept(offer: OfferView): Promise<void> {
      if (!cardOf(offer) || cardOf(offer)?.busy) return;
      patch(offer, { busy: "accept", problem: null });
      const outcome = await flowOf(offer)
        .accept(offer.jobType)
        .catch(() => FAILED);
      if (isStopped) return;
      const offline = offlineText(outcome);
      if (offline) return patch(offer, { busy: null, problem: t(offline) });
      if (outcome.kind === "failed") {
        return patch(offer, { busy: null, problem: errorMessage(outcome.error) });
      }
      reread();
      // Not answered: the one who was first can still take it back, and then it is listed again.
      if (outcome.kind === "taken") return patch(offer, { busy: null, state: "lost" });
      answered.add(keyOf(offer));
      drop(offer);
      if (outcome.kind === "gone") {
        endUndo();
        return show({ text: t("techJob.gone"), undo: null }, null, TOLD_MS);
      }
      showYours(offer);
    },
    /** Sent when the time to undo is over. */
    pass(offer: OfferView): void {
      if (!cardOf(offer) || cardOf(offer)?.busy) return;
      endUndo();
      nos.add(keyOf(offer));
      drop(offer);
      show({ text: t("offers.passed"), undo: "ready" }, { offer, was: "no" });
    },
    async undo(): Promise<void> {
      if (!undoable || toast?.undo !== "ready") return;
      const { offer, was } = undoable;
      if (was === "yes") return undoYes(offer);
      show(null);
      nos.keep((one) => one !== keyOf(offer));
      put(offer);
    },
    /** OK on a card that was lost. */
    close: drop,
    /** A finger is on a card that would go: it waits. */
    hold(offer: OfferView, isOn: boolean): void {
      if (isOn) held.add(keyOf(offer));
      else held.delete(keyOf(offer));
      const one = leaving.get(keyOf(offer));
      if (!one) return;
      if (isOn && "timer" in one) {
        clearTimeout(one.timer);
        leaving.set(keyOf(offer), { remaining: one.until - now() });
      }
      if (!isOn && "remaining" in one) leaveIn(offer, one.remaining);
      patch(offer, { isHeld: isOn });
    },
    toast: () => toast,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    /** Moves with every change, for `useSyncExternalStore`. */
    version: () => version,
    /** Today is gone. A no that waits is kept and sent next time. */
    stop() {
      stopWatching();
      forget();
    },
  };
}

export type OfferRailStore = ReturnType<typeof createOfferRail>;

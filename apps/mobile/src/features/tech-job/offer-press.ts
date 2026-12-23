// Answers one offer: from the screen's buttons, or from a push button press that waits in memory
// until the offer screen takes it (B361). Never a route param: a link must not accept a job.
// Specs: agent-os/specs/2026-12-22-1130-offer-push-buttons, 2026-12-23-0037-offer-answer-retry
import {
  type ApiClient,
  type ApiResult,
  acceptOffer,
  declineOffer,
  type JobWork,
  type OfferPushAction,
  type OfferView,
  type SessionStore,
} from "@jovi/shared";
import { type AcceptOutcome, afterAccept, afterDecline, type DeclineOutcome } from "./offer";
import { jobRoute, offerRoute } from "./routes";

/** How long after a tap its second try may still go out. A push press brings its own `sendUntil`. */
const SEND_WITHIN_MS = 30_000;

interface Offer {
  businessId: string;
  jobId: string;
}

export interface HeldPress extends Offer {
  answer: OfferPushAction;
  /** After this the press is too old to send, also when its screen shows late. */
  sendUntil: number;
}

/** Presses on their way to the offer screen, one per job. */
export function createPressHold(now: () => number) {
  const held = new Map<string, Pick<HeldPress, "answer" | "sendUntil">>();
  const key = (businessId: string, jobId: string) => `${businessId}.${jobId}`;
  /** The held press, or null when there is none or it is too old. */
  const inTime = (businessId: string, jobId: string) => {
    const press = held.get(key(businessId, jobId));
    return press && now() <= press.sendUntil ? press : null;
  };
  return {
    put({ businessId, jobId, answer, sendUntil }: HeldPress): void {
      held.set(key(businessId, jobId), { answer, sendUntil });
    },
    has: (businessId: string, jobId: string) => inTime(businessId, jobId) !== null,
    /** Gives the press out once. */
    take(businessId: string, jobId: string): Pick<HeldPress, "answer" | "sendUntil"> | null {
      const press = inTime(businessId, jobId);
      held.delete(key(businessId, jobId));
      return press;
    },
    /** The person left: their press must never go out as someone else. */
    clear: () => held.clear(),
  };
}

export type PressHold = ReturnType<typeof createPressHold>;
export type OfferAnswer = AcceptOutcome | DeclineOutcome;

/** The screen on top: its path and its `businessId` param. */
export interface ShownScreen {
  pathname: string;
  businessId: string | string[] | undefined;
}

/** Opens each offer once: a second copy under it would still show Accept after the answer. */
export function openOffers(
  offers: readonly Offer[],
  shown: ShownScreen,
  router: Record<"push" | "replace", (href: ReturnType<typeof offerRoute>) => void>,
): void {
  let top = shown;
  for (const { businessId, jobId } of offers) {
    const pathname = `/offer/${jobId}`;
    const onTop = top.pathname === pathname && top.businessId === businessId;
    router[onTop ? "replace" : "push"](offerRoute(businessId, jobId));
    top = { pathname, businessId };
  }
}

export interface OfferFlowDeps extends Offer {
  hold: Pick<PressHold, "take">;
  call: ApiClient["call"];
  /** Asks for a token with new claims. Keeps the old one when it fails. */
  refreshSession: () => Promise<void>;
  session: Pick<SessionStore, "state">;
  now: () => number;
  router: {
    canGoBack: () => boolean;
    back: () => void;
    replace: (href: ReturnType<typeof jobRoute> | "/today") => void;
  };
  /** Reads the offer and the offers list again. */
  reread: () => void;
  saveWork: (work: JobWork) => void;
  /** Whether this offer's screen is the one on top now. */
  isFocused: () => boolean;
  /** Keeps the step until this offer's screen is on top again. */
  leaveLater: (leave: () => void) => void;
}

export function offerFlow(deps: OfferFlowDeps) {
  const { businessId, jobId, hold, call, refreshSession, session, now } = deps;
  const { router, reread, saveWork, isFocused, leaveLater } = deps;
  const input = { params: { jobId }, body: { businessId } };

  const personNow = () => {
    const state = session.state();
    return state.status === "signed_in" ? state.session.userId : null;
  };

  /**
   * A 403 may only mean the token is older than the tech's access (B395): refresh it and send once
   * more. Safe to send twice: the API refuses with a 403 before it changes anything.
   */
  async function sendAnswer<T>(
    send: () => Promise<ApiResult<T>>,
    sendUntil = now() + SEND_WITHIN_MS,
  ): Promise<ApiResult<T>> {
    // Read before the first try: someone else may sign in while it is on its way.
    const person = personNow();
    const first = await send();
    if (first.ok || first.status !== 403) return first;
    try {
      await refreshSession();
    } catch (error) {
      // The second try still says what is wrong. The name only: a message may hold a token.
      console.warn("offer refresh failed", error instanceof Error ? error.name : "unknown");
    }
    if (person === null || personNow() !== person) return first;
    if (now() > sendUntil) {
      return { ok: false, error: { code: "service_unavailable", message: "Too late to send" } };
    }
    return send();
  }

  /** The router moves the screen on top, so never while that is another one. */
  function leave(step: () => void) {
    if (isFocused()) step();
    else leaveLater(step);
  }

  async function accept(
    jobType: OfferView["jobType"] | null,
    sendUntil?: number,
  ): Promise<AcceptOutcome> {
    const step = afterAccept(await sendAnswer(() => call(acceptOffer, input), sendUntil), jobType);
    if (step.work) saveWork(step.work);
    if (step.open === "job") leave(() => router.replace(jobRoute(businessId, jobId)));
    return step.outcome;
  }

  async function pass(sendUntil?: number): Promise<DeclineOutcome> {
    const step = afterDecline(await sendAnswer(() => call(declineOffer, input), sendUntil));
    if (step.goBack) {
      reread();
      leave(() => {
        if (router.canGoBack()) router.back();
        else router.replace("/today");
      });
    }
    return step.outcome;
  }

  return {
    accept,
    pass,
    /** Sends the held press, once. Null: none was held. */
    async sendPress(): Promise<OfferAnswer | null> {
      const press = hold.take(businessId, jobId);
      if (press === null) return null;
      const { answer, sendUntil } = press;
      return answer === "accept" ? accept(null, sendUntil) : pass(sendUntil);
    },
  };
}

/**
 * True while a press is sent, and once it is settled: nothing to read or show but its result.
 * No network or another failure shows the offer with both buttons.
 */
export function pressDecides(fromPress: boolean, answer: OfferAnswer | null): boolean {
  if (!fromPress) return false;
  if (answer === null) return true;
  return !["accept_offline", "offline", "failed"].includes(answer.kind);
}

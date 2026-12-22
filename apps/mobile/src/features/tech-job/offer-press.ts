// Answers one offer: from the screen's buttons, or from a push button press that waits in memory
// until the offer screen takes it (B361). Never a route param: a link must not accept a job.
// Spec: agent-os/specs/2026-12-22-1130-offer-push-buttons
import {
  type ApiClient,
  acceptOffer,
  declineOffer,
  type JobWork,
  type OfferPushAction,
  type OfferView,
} from "@jovi/shared";
import { type AcceptOutcome, afterAccept, afterDecline, type DeclineOutcome } from "./offer";
import { jobRoute, offerRoute } from "./routes";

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
  /** The held answer, or null when there is none or it is too old. */
  const inTime = (businessId: string, jobId: string) => {
    const press = held.get(key(businessId, jobId));
    return press && now() <= press.sendUntil ? press.answer : null;
  };
  return {
    put({ businessId, jobId, answer, sendUntil }: HeldPress): void {
      held.set(key(businessId, jobId), { answer, sendUntil });
    },
    has: (businessId: string, jobId: string) => inTime(businessId, jobId) !== null,
    /** Gives the press out once. */
    take(businessId: string, jobId: string): OfferPushAction | null {
      const answer = inTime(businessId, jobId);
      held.delete(key(businessId, jobId));
      return answer;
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
  const { businessId, jobId, hold, call, router, reread, saveWork, isFocused, leaveLater } = deps;
  const input = { params: { jobId }, body: { businessId } };

  /** The router moves the screen on top, so never while that is another one. */
  function leave(step: () => void) {
    if (isFocused()) step();
    else leaveLater(step);
  }

  async function accept(jobType: OfferView["jobType"] | null): Promise<AcceptOutcome> {
    const step = afterAccept(await call(acceptOffer, input), jobType);
    if (step.work) saveWork(step.work);
    if (step.open === "job") leave(() => router.replace(jobRoute(businessId, jobId)));
    return step.outcome;
  }

  async function pass(): Promise<DeclineOutcome> {
    const step = afterDecline(await call(declineOffer, input));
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
      const answer = hold.take(businessId, jobId);
      if (answer === null) return null;
      return answer === "accept" ? accept(null) : pass();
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

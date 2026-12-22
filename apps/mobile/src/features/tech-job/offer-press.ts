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
import { jobRoute } from "./routes";

export interface HeldPress {
  businessId: string;
  jobId: string;
  answer: OfferPushAction;
}

/** Presses on their way to the offer screen, one per job. */
export function createPressHold() {
  const held = new Map<string, OfferPushAction>();
  const key = (businessId: string, jobId: string) => `${businessId}.${jobId}`;
  return {
    put({ businessId, jobId, answer }: HeldPress): void {
      held.set(key(businessId, jobId), answer);
    },
    has: (businessId: string, jobId: string) => held.has(key(businessId, jobId)),
    /** Gives the press out once. */
    take(businessId: string, jobId: string): OfferPushAction | null {
      const answer = held.get(key(businessId, jobId)) ?? null;
      held.delete(key(businessId, jobId));
      return answer;
    },
    /** The person left: their press must never go out as someone else. */
    clear: () => held.clear(),
  };
}

export type PressHold = ReturnType<typeof createPressHold>;
export type OfferAnswer = AcceptOutcome | DeclineOutcome;

export interface OfferFlowDeps {
  businessId: string;
  jobId: string;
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
}

export function offerFlow(deps: OfferFlowDeps) {
  const { businessId, jobId, hold, call, router, reread, saveWork } = deps;
  const input = { params: { jobId }, body: { businessId } };

  async function accept(jobType: OfferView["jobType"] | null): Promise<AcceptOutcome> {
    const step = afterAccept(await call(acceptOffer, input), jobType);
    if (step.work) saveWork(step.work);
    if (step.open === "job") router.replace(jobRoute(businessId, jobId));
    return step.outcome;
  }

  async function pass(): Promise<DeclineOutcome> {
    const step = afterDecline(await call(declineOffer, input));
    if (step.goBack) {
      reread();
      if (router.canGoBack()) router.back();
      else router.replace("/today");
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

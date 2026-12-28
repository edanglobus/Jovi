// Dispatch use cases (F2): send offers, direct assign, the tech's view, accept, decline.
import type {
  FieldProblem,
  Job,
  JobContact,
  OfferFilter,
  OfferView,
  SkippedTech,
} from "@jovi/shared";
import type { DomainEvent } from "../../../platform/events";
import { type OutboxDeliverer, REQUEST_DELIVER_MAX } from "../../../platform/outbox";
import { offerOf } from "./offer-money";
import type { Offer, OffersRepo, SendOnce } from "./ports";

/** Written to the outbox with the saved offers (B76). Listeners: messaging (job_offer push). */
export type OffersSent = DomainEvent<"OffersSent", { jobId: string; sentBy: string }>;

export type DispatchError =
  | { code: "invalid"; problems: FieldProblem[] }
  | { code: "tech_busy"; busyJobIds: string[] }
  | { code: "not_found" | "job_not_open" | "no_techs" | "job_taken" | "offer_answered" }
  | { code: "undo_too_late" }
  | { code: "idempotency_key_reused" };

type Result<T> = { ok: true; value: T } | { ok: false; error: DispatchError };

const NOT_A_TECH = "Not an active member who can accept jobs";
const NOT_AVAILABLE = "Not available for offers";
const fail = (code: Exclude<DispatchError["code"], "invalid" | "tech_busy">) =>
  ({ ok: false, error: { code } }) as const;
const invalid = (problems: FieldProblem[]) =>
  ({ ok: false, error: { code: "invalid", problems } }) as const;

export const sendOffers =
  ({ offers, outbox }: { offers: OffersRepo; outbox: Pick<OutboxDeliverer, "deliverDue"> }) =>
  async (
    userId: string,
    input: {
      businessId: string;
      jobId: string;
      techIds?: string[] | undefined;
      only?: OfferFilter | undefined;
    },
    once: SendOnce | null = null,
  ): Promise<
    Result<{ job: Job; offers: Offer[]; askedTechIds: string[]; skipped: SkippedTech[] }>
  > => {
    const techIds = input.techIds ?? null;
    const only = input.only ?? null;
    const saved = await offers.send(userId, input.businessId, input.jobId, techIds, only, once);
    switch (saved.outcome) {
      case "sent": {
        // The repo wrote OffersSent with the offers. Deliver it now, so the push goes out inside
        // the request while Cloud Run gives the CPU. deliverDue never throws; the timer retries.
        // A small claim: rows of other businesses wait for the timer, not this owner's request.
        await outbox.deliverDue(REQUEST_DELIVER_MAX);
        const { outcome: _, ...value } = saved;
        return { ok: true, value };
      }
      case "bad_techs":
      case "unavailable": {
        // Point at each bad entry of the list, so the screen marks the right person.
        const message = saved.outcome === "bad_techs" ? NOT_A_TECH : NOT_AVAILABLE;
        return invalid(
          (techIds ?? [])
            .map((id, index) => ({ id, index }))
            .filter(({ id }) => saved.techIds.includes(id))
            .map(({ index }) => ({ path: `techIds.${index}`, message })),
        );
      }
      case "not_found":
        return fail("not_found");
      case "not_open":
        return fail("job_not_open");
      case "no_techs":
        return fail("no_techs");
      case "idempotency_key_reused":
        return fail("idempotency_key_reused");
    }
  };

export const assignJob =
  ({ offers, outbox }: { offers: OffersRepo; outbox: Pick<OutboxDeliverer, "deliverDue"> }) =>
  async (
    userId: string,
    input: { businessId: string; jobId: string; techId: string; allowOverlap?: boolean },
  ): Promise<Result<{ job: Job; techNotified: boolean }>> => {
    const saved = await offers.assign(
      userId,
      input.businessId,
      input.jobId,
      input.techId,
      input.allowOverlap ?? false,
    );
    switch (saved.outcome) {
      case "assigned":
        // B234: the tech's job_changed push waits in the outbox; send it now (never throws).
        if (saved.techNotified) await outbox.deliverDue(REQUEST_DELIVER_MAX);
        return { ok: true, value: { job: saved.job, techNotified: saved.techNotified } };
      case "tech_busy":
        return { ok: false, error: { code: "tech_busy", busyJobIds: saved.busyJobIds } };
      case "bad_tech":
        return invalid([{ path: "techId", message: NOT_A_TECH }]);
      case "not_found":
        return fail("not_found");
      case "not_open":
        return fail("job_not_open");
    }
  };

export const getOffer =
  ({ offers }: { offers: OffersRepo }) =>
  async (
    userId: string,
    businessId: string,
    jobId: string,
  ): Promise<Result<{ offer: OfferView }>> => {
    const found = await offers.view(userId, businessId, jobId);
    return found.outcome === "found"
      ? { ok: true, value: { offer: offerOf(found.offer) } }
      : fail("not_found");
  };

/** The caller's own open offers, for their Today (B376). */
export const listMyOffers =
  ({ offers }: { offers: Pick<OffersRepo, "listOpen"> }) =>
  async (userId: string): Promise<{ offers: OfferView[] }> => ({
    offers: (await offers.listOpen(userId)).map(offerOf),
  });

export const acceptOffer =
  ({ offers, outbox }: { offers: OffersRepo; outbox: Pick<OutboxDeliverer, "deliverDue"> }) =>
  async (
    userId: string,
    businessId: string,
    jobId: string,
  ): Promise<Result<{ job: Job; customer: JobContact }>> => {
    const answer = await offers.accept(userId, businessId, jobId);
    switch (answer.outcome) {
      case "accepted":
        // The office's job_taken push waits in the outbox (B72): send it now, like sendOffers.
        // Runs on every accepted answer (first or repeat); deliverDue never throws; the timer retries.
        await outbox.deliverDue(REQUEST_DELIVER_MAX);
        return { ok: true, value: { job: answer.job, customer: answer.customer } };
      case "taken":
        return fail("job_taken");
      case "not_found":
        return fail("not_found");
    }
  };

/** Undo right after Take it (B898). */
export const undoAccept =
  ({ offers, outbox }: { offers: OffersRepo; outbox: Pick<OutboxDeliverer, "deliverDue"> }) =>
  async (
    userId: string,
    businessId: string,
    jobId: string,
  ): Promise<Result<{ offer: OfferView }>> => {
    const answer = await offers.undoAccept(userId, businessId, jobId);
    switch (answer.outcome) {
      case "undone":
        // The office was told it is taken: tell it now that it is not. deliverDue never throws.
        await outbox.deliverDue(REQUEST_DELIVER_MAX);
        return { ok: true, value: { offer: offerOf(answer.offer) } };
      case "too_late":
        return fail("undo_too_late");
      case "not_found":
        return fail("not_found");
    }
  };

export const declineOffer =
  ({ offers }: { offers: OffersRepo }) =>
  async (userId: string, businessId: string, jobId: string): Promise<Result<null>> => {
    const answer = await offers.decline(userId, businessId, jobId);
    switch (answer.outcome) {
      case "declined":
        return { ok: true, value: null };
      case "answered":
        return fail("offer_answered");
      case "not_found":
        return fail("not_found");
    }
  };

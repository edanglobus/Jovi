// HTTP side of dispatch (spec 2026-12-14-0020-offer-accept).
import {
  acceptOffer as acceptOfferRoute,
  assignJob as assignJobRoute,
  declineOffer as declineOfferRoute,
  getAvailability as getAvailabilityRoute,
  getOffer as getOfferRoute,
  listMyOffers as listMyOffersRoute,
  measureOfferDistance as measureOfferDistanceRoute,
  sendOffers as sendOffersRoute,
  setAvailability as setAvailabilityRoute,
  undoAccept as undoAcceptRoute,
} from "@jovi/shared";
import type { Hono } from "hono";
import {
  AppError,
  conflict,
  notFound,
  rateLimited,
  validationFailed,
} from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import { requestHash } from "../../../../platform/idempotency";
import { limiter, type RateLimits } from "../../../../platform/rate-limit";
import type { getAvailability, setAvailability } from "../../application/availability";
import type { measureOfferDistance } from "../../application/measure-distance";
import type {
  acceptOffer,
  assignJob,
  DispatchError,
  declineOffer,
  getOffer,
  listMyOffers,
  sendOffers,
  undoAccept,
} from "../../application/offers";

export interface DispatchRouteDeps {
  sendOffers: ReturnType<typeof sendOffers>;
  assignJob: ReturnType<typeof assignJob>;
  getOffer: ReturnType<typeof getOffer>;
  listMyOffers: ReturnType<typeof listMyOffers>;
  measureOfferDistance: ReturnType<typeof measureOfferDistance>;
  acceptOffer: ReturnType<typeof acceptOffer>;
  undoAccept: ReturnType<typeof undoAccept>;
  declineOffer: ReturnType<typeof declineOffer>;
  getAvailability: ReturnType<typeof getAvailability>;
  setAvailability: ReturnType<typeof setAvailability>;
  /** Shared by every API instance (B178). */
  rateLimits: RateLimits;
}

function toHttpError(error: DispatchError): Error {
  switch (error.code) {
    case "invalid":
      return validationFailed(error.problems);
    case "not_found":
      return notFound("not_found", "Not found");
    case "job_not_open":
      return conflict("job_not_open", "This job is no longer open to send or assign");
    case "no_techs":
      return conflict("no_techs", "No one else in your business can accept jobs yet");
    case "job_taken":
      return conflict("job_taken", "Job taken");
    case "undo_too_late":
      return conflict("undo_too_late", "It is too late to undo. You can still give the job back");
    case "offer_answered":
      return conflict("offer_answered", "You already answered this offer");
    case "idempotency_key_reused":
      return conflict(
        "idempotency_key_reused",
        "This Idempotency-Key was used for another request. Make a new key for each action",
      );
    case "tech_busy":
      // The app shows the overlap warning, then sends again with allowOverlap (F11).
      return new AppError({
        kind: "conflict",
        code: "tech_busy",
        message: "This tech has another job at that time. Send again to assign anyway",
        details: error.busyJobIds.map((id) => ({ path: "busyJobIds", message: id })),
      });
  }
}

/**
 * The database's live check said no (removed since the token): same as no offer. The cause puts
 * its code in the log, so a broken grant (42501 too) does not look like a gone offer.
 */
async function notMemberIsNotFound<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof AppError && error.code === "permission_denied") {
      throw notFound("not_found", "Not found", error.cause ?? error);
    }
    throw error;
  }
}

// The app measures once per offer screen. A cap per tech and job stops many made-up `from`
// points from pinning down the customer's door (with the 0.5 mi steps).
const MEASURES_PER_JOB_PER_HOUR = 10;

export function mountDispatchRoutes(app: Hono<AppEnv>, deps: DispatchRouteDeps) {
  const measures = limiter(deps.rateLimits, {
    name: "offer_distance_per_user_job",
    limit: MEASURES_PER_JOB_PER_HOUR,
    windowMs: 3_600_000,
  });

  mountRoute(app, sendOffersRoute, async ({ caller, params, body, idempotencyKey: key }) => {
    assertCan(caller, body.businessId, "job.assign");
    // The same techs in another order are the same send.
    const request = { params, body: { ...body, techIds: body.techIds?.toSorted() } };
    const once = key ? { key, requestHash: requestHash(sendOffersRoute.id, request) } : null;
    const result = await deps.sendOffers(caller.userId, { ...body, jobId: params.jobId }, once);
    if (!result.ok) throw toHttpError(result.error);
    return result.value;
  });

  mountRoute(app, assignJobRoute, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "job.assign");
    const result = await deps.assignJob(caller.userId, { ...body, jobId: params.jobId });
    if (!result.ok) throw toHttpError(result.error);
    return result.value;
  });

  mountRoute(app, getOfferRoute, async ({ caller, params, query }) => {
    assertCan(caller, query.businessId, "job.accept");
    const result = await deps.getOffer(caller.userId, query.businessId, params.jobId);
    if (!result.ok) throw toHttpError(result.error);
    return result.value;
  });

  // No business check: the database keeps only businesses where the caller accepts jobs now.
  mountRoute(app, listMyOffersRoute, async ({ caller }) => {
    return deps.listMyOffers(caller.userId);
  });

  // B62: the phone's point comes in the body and is never logged; only miles go back.
  mountRoute(app, measureOfferDistanceRoute, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "job.accept");
    if (!(await measures.hit(`${caller.userId}:${params.jobId}`))) {
      throw rateLimited("offer_distance_per_user_job");
    }
    const result = await notMemberIsNotFound(() =>
      deps.measureOfferDistance(caller.userId, body.businessId, params.jobId, body.from),
    );
    if (!result.ok && result.error === "rate_limited") {
      throw rateLimited("offer_distance_per_offer");
    }
    if (!result.ok) throw notFound("not_found", "Not found");
    return result.value;
  });

  mountRoute(app, acceptOfferRoute, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "job.accept");
    const result = await notMemberIsNotFound(() =>
      deps.acceptOffer(caller.userId, body.businessId, params.jobId),
    );
    if (!result.ok) throw toHttpError(result.error);
    return result.value;
  });

  mountRoute(app, undoAcceptRoute, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "job.accept");
    const result = await notMemberIsNotFound(() =>
      deps.undoAccept(caller.userId, body.businessId, params.jobId),
    );
    if (!result.ok) throw toHttpError(result.error);
    return result.value;
  });

  mountRoute(app, declineOfferRoute, async ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "job.accept");
    const result = await notMemberIsNotFound(() =>
      deps.declineOffer(caller.userId, body.businessId, params.jobId),
    );
    if (!result.ok) throw toHttpError(result.error);
  });

  // Availability (B75): the tech's own switch.
  mountRoute(app, getAvailabilityRoute, async ({ caller, query }) => {
    assertCan(caller, query.businessId, "job.accept");
    const result = await deps.getAvailability(caller.userId, query.businessId);
    if (!result.ok) throw notFound("not_found", "Not found");
    return { availability: { available: result.value } };
  });

  mountRoute(app, setAvailabilityRoute, async ({ caller, body }) => {
    assertCan(caller, body.businessId, "job.accept");
    const result = await deps.setAvailability(caller.userId, body);
    if (!result.ok) throw notFound("not_found", "Not found");
    return { availability: { available: result.value } };
  });
}

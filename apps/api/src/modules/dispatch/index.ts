// Module: dispatch. Job offers to technicians, accept, fallback. Publishes: OffersSent (later JobAccepted, OfferExpired).
// This file is the only public door into the module. Other modules import from here only.
import type { Db } from "../../platform/db";
import type { EventBus } from "../../platform/events";
import { createAvailabilityRepo, createOffersRepo } from "./adapters/db/offers.repo";
import { mountDispatchRoutes } from "./adapters/http/dispatch.routes";
import { getAvailability, setAvailability } from "./application/availability";
import { acceptOffer, assignJob, declineOffer, getOffer, sendOffers } from "./application/offers";

export type { OffersSent } from "./application/offers";
export { mountDispatchRoutes };

export function createDispatchModule(deps: { db: Db; events: EventBus }) {
  const offers = createOffersRepo(deps.db);
  const availability = createAvailabilityRepo(deps.db);
  return {
    sendOffers: sendOffers({ offers, events: deps.events }),
    assignJob: assignJob({ offers }),
    getOffer: getOffer({ offers }),
    acceptOffer: acceptOffer({ offers }),
    declineOffer: declineOffer({ offers }),
    getAvailability: getAvailability({ availability }),
    setAvailability: setAvailability({ availability }),
  };
}

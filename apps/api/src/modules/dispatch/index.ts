// Module: dispatch. Job offers to technicians, accept, fallback. Publishes: JobAccepted, OfferExpired.
// This file is the only public door into the module. Other modules import from here only.
import type { Db } from "../../platform/db";
import { createOffersRepo } from "./adapters/db/offers.repo";
import { mountDispatchRoutes } from "./adapters/http/dispatch.routes";
import { acceptOffer, assignJob, declineOffer, getOffer, sendOffers } from "./application/offers";

export { mountDispatchRoutes };

export function createDispatchModule(deps: { db: Db }) {
  const offers = createOffersRepo(deps.db);
  return {
    sendOffers: sendOffers({ offers }),
    assignJob: assignJob({ offers }),
    getOffer: getOffer({ offers }),
    acceptOffer: acceptOffer({ offers }),
    declineOffer: declineOffer({ offers }),
  };
}

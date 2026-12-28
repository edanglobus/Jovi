// Module: dispatch. Job offers to technicians, accept, hand back, take back, pull back, fallback, links for people with no login. Writes to the outbox: OffersSent (later JobAccepted, OfferExpired).
// This file is the only public door into the module. Other modules import from here only.
import type { Db } from "../../platform/db";
import { hashLinkToken, newLinkToken } from "../../platform/link-token";
import type { OutboxDeliverer } from "../../platform/outbox";
import type { RateLimits } from "../../platform/rate-limit";
import { createFreeAtRepo } from "./adapters/db/free-at.repo";
import { createHandBackRepo } from "./adapters/db/hand-back.repo";
import { createJobLinkPageRepo } from "./adapters/db/job-link-page.repo";
import { createJobLinksRepo } from "./adapters/db/job-links.repo";
import {
  createAvailabilityRepo,
  createOffersRepo,
  createUnavailableRepo,
} from "./adapters/db/offers.repo";
import { createOpenLinksRepo } from "./adapters/db/open-links.repo";
import { createPassedJobsRepo } from "./adapters/db/passed-jobs.repo";
import { createPullBackRepo } from "./adapters/db/pull-back.repo";
import { createTakeBackRepo } from "./adapters/db/take-back.repo";
import { mountDispatchRoutes } from "./adapters/http/dispatch.routes";
import { mountFreeAtRoutes } from "./adapters/http/free-at.routes";
import { mountHandBackRoutes } from "./adapters/http/hand-back.routes";
import { mountDispatchPages } from "./adapters/http/job-link.page";
import { mountJobLinkRoutes } from "./adapters/http/job-links.routes";
import { mountOpenLinkRoutes } from "./adapters/http/open-links.routes";
import { mountPassedJobRoutes } from "./adapters/http/passed-jobs.routes";
import { mountPullBackRoutes } from "./adapters/http/pull-back.routes";
import { mountTakeBackRoutes } from "./adapters/http/take-back.routes";
import { mountUnavailableRoutes } from "./adapters/http/unavailable.routes";
import { getAvailability, listUnavailableTechs, setAvailability } from "./application/availability";
import { listTechsFreeAt } from "./application/free-at";
import { handBackJob } from "./application/hand-back";
import { jobLinkPage } from "./application/job-link-page";
import { jobLinks } from "./application/job-links";
import { measureOfferDistance } from "./application/measure-distance";
import {
  acceptOffer,
  assignJob,
  declineOffer,
  getOffer,
  listMyOffers,
  sendOffers,
  undoAccept,
} from "./application/offers";
import { openLinks } from "./application/open-links";
import { passedJobs } from "./application/passed-jobs";
import { pullBackJob } from "./application/pull-back";
import { takeBackJob } from "./application/take-back";

export type { OffersSent } from "./application/offers";
export {
  mountDispatchPages,
  mountDispatchRoutes,
  mountFreeAtRoutes,
  mountHandBackRoutes,
  mountJobLinkRoutes,
  mountOpenLinkRoutes,
  mountPassedJobRoutes,
  mountPullBackRoutes,
  mountTakeBackRoutes,
  mountUnavailableRoutes,
};

export function createDispatchModule(deps: {
  db: Db;
  outbox: Pick<OutboxDeliverer, "deliverDue">;
  /** The measure and link limits, shared by every API instance (B178). */
  rateLimits: RateLimits;
  /** The address of the pages the job links open (B653). */
  publicApiUrl: string;
}) {
  const offers = createOffersRepo(deps.db);
  const availability = createAvailabilityRepo(deps.db);
  const making = {
    newToken: newLinkToken,
    hashToken: hashLinkToken,
    publicApiUrl: deps.publicApiUrl,
    now: () => new Date(),
  };
  return {
    sendOffers: sendOffers({ offers, outbox: deps.outbox }),
    assignJob: assignJob({ offers, outbox: deps.outbox }),
    getOffer: getOffer({ offers }),
    listMyOffers: listMyOffers({ offers }),
    measureOfferDistance: measureOfferDistance({ offers }),
    acceptOffer: acceptOffer({ offers, outbox: deps.outbox }),
    undoAccept: undoAccept({ offers, outbox: deps.outbox }),
    declineOffer: declineOffer({ offers }),
    getAvailability: getAvailability({ availability }),
    setAvailability: setAvailability({ availability }),
    listUnavailableTechs: listUnavailableTechs({ unavailable: createUnavailableRepo(deps.db) }),
    listTechsFreeAt: listTechsFreeAt({ freeAt: createFreeAtRepo(deps.db) }),
    handBackJob: handBackJob({ handBacks: createHandBackRepo(deps.db), outbox: deps.outbox }),
    takeBackJob: takeBackJob({ takeBacks: createTakeBackRepo(deps.db), outbox: deps.outbox }),
    pullBackJob: pullBackJob({ pullBacks: createPullBackRepo(deps.db), outbox: deps.outbox }),
    jobLinks: jobLinks({ ...making, links: createJobLinksRepo(deps.db, deps.rateLimits) }),
    openLinks: openLinks({ ...making, links: createOpenLinksRepo(deps.db, deps.rateLimits) }),
    jobLinkPage: jobLinkPage({
      page: createJobLinkPageRepo(deps.db),
      outbox: deps.outbox,
      hashToken: hashLinkToken,
    }),
    passedJobs: passedJobs({ passes: createPassedJobsRepo(deps.db), hashToken: hashLinkToken }),
    newBrowserKey: newLinkToken,
    rateLimits: deps.rateLimits,
  };
}

// Module: billing. Plans as data, and the one check of a paid feature that counts each use
// (B677). Publishes PaidFeatureDayFull (outbox) and listens to it itself (B679).
// This file is the only public door into the module. Other modules import from here only.
import type { Db } from "../../platform/db";
import type { EventBus } from "../../platform/events";
import { outsideTransaction } from "../../platform/outside-transaction";
import { createBillingRepo } from "./adapters/db/billing.repo";
import { emailDayFull, type PaidFeatureDayFull } from "./application/email-day-full";

export { addressSearchOff, featureOff } from "./application/feature-off";

/**
 * `take` before each paid call: it answers the outcome and throws only when the check itself
 * fails. `giveBack` only after a refusal that is sure (a 4xx), never after a time out.
 * Never inside another transaction: `take` holds the day's count of every business.
 */
export const createBillingModule = (deps: { db: Db }) =>
  outsideTransaction("billing", createBillingRepo(deps.db));

/** The events billing listens to. */
export function subscribeBilling(events: EventBus, deps: Parameters<typeof emailDayFull>[0]) {
  // Written by billing.take, after the commit.
  events.subscribe<PaidFeatureDayFull>("PaidFeatureDayFull", emailDayFull(deps));
}

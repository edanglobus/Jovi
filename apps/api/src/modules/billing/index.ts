// Module: billing. Plans as data, and the one check of a paid feature that counts each use
// (B677), and the admin page's businesses, history (B681), plans and switches (B848). Publishes PaidFeatureDayFull
// (B679) and AdminChangeSaved (B681) to the outbox and listens to both itself.
// This file is the only public door into the module. Other modules import from here only.
import type { Db } from "../../platform/db";
import type { EventBus } from "../../platform/events";
import type { OutboxDeliverer } from "../../platform/outbox";
import { outsideTransaction } from "../../platform/outside-transaction";
import { createAdminEmails, createAdminRepo, createChangeEmails } from "./adapters/db/admin.repo";
import { createBillingRepo } from "./adapters/db/billing.repo";
import { mountAdminRoutes } from "./adapters/http/admin.routes";
import { adminPage } from "./application/admin";
import { type AdminChangeSaved, emailAdminChange } from "./application/email-admin-change";
import { emailDayFull, type PaidFeatureDayFull } from "./application/email-day-full";

export { addressSearchOff, featureOff } from "./application/feature-off";
export { mountAdminRoutes };

/**
 * `take` before each paid call: it answers the outcome and throws only when the check itself
 * fails. `giveBack` only after a refusal that is sure (a 4xx), never after a time out.
 * Never inside another transaction: `take` holds the day's count of every business.
 */
export const createBillingModule = (deps: { db: Db }) =>
  outsideTransaction("billing", createBillingRepo(deps.db));

/** What the admin page reads and changes. */
export const createAdminPage = (deps: { db: Db; outbox: Pick<OutboxDeliverer, "deliverDue"> }) =>
  adminPage({ admin: createAdminRepo(deps.db), outbox: deps.outbox });

/** The events billing listens to. */
export function subscribeBilling(
  events: EventBus,
  deps: Omit<Parameters<typeof emailDayFull>[0], "admins"> & { db: Db },
) {
  // Written by billing.take, after the commit.
  events.subscribe<PaidFeatureDayFull>(
    "PaidFeatureDayFull",
    emailDayFull({ ...deps, admins: createAdminEmails(deps.db) }),
  );
}

/** The email to each admin about a change on the admin page (B681). */
export function subscribeAdminChanges(
  events: EventBus,
  deps: Omit<Parameters<typeof emailAdminChange>[0], "changes"> & { db: Db },
) {
  // Written by billing.tell_admins with the change, one per admin.
  events.subscribe<AdminChangeSaved>(
    "AdminChangeSaved",
    emailAdminChange({ ...deps, changes: createChangeEmails(deps.db) }),
  );
}

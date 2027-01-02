import { randomBytes } from "node:crypto";
import { getHealth, IMPORT_FILE_PATHS, MAX_IMPORT_BODY_BYTES } from "@jovi/shared";
import { Hono } from "hono";
import { createSessionMinter, type SessionMinter } from "./integrations/auth-session";
import { createFakeEmailSender, type EmailSender } from "./integrations/email";
import { createFakeLeakedPasswords, type LeakedPasswords } from "./integrations/leaked-passwords";
import { createCountedMaps, createFakeMapsProvider, type MapsProvider } from "./integrations/maps";
import { createFakePdfWriter, type PdfWriter } from "./integrations/pdf";
import {
  createFakePushReceipts,
  createFakePushSender,
  type PushReceipts,
  type PushSender,
} from "./integrations/push";
import { createFakeSmsProvider, type SmsProvider } from "./integrations/sms";
import {
  createFakeSpreadsheetWriter,
  createSpreadsheetReader,
  type SpreadsheetWriter,
} from "./integrations/spreadsheet";
import {
  createFakeFileStorage,
  createOffLogoReader,
  type FileStorage,
  type LogoReader,
  type StorageRemover,
  type StorageWriter,
} from "./integrations/storage";
import {
  analyticsQueueHandlers,
  createAnalyticsModule,
  mountArchiveRoutes,
  mountExportCompareRoutes,
  mountExportQueueRoutes,
  mountExportRoutes,
  mountGetStartedRoutes,
  mountInsightsRoutes,
  mountMoneyToActOnRoutes,
  mountOwnerInsightsRoutes,
  mountOwnPayRoutes,
  mountReturningCustomersRoutes,
  mountSettleUpRoutes,
  mountTechPayRoutes,
} from "./modules/analytics";
import {
  createAdminPage,
  createBillingModule,
  mountAdminRoutes,
  subscribeAdminChanges,
  subscribeBilling,
} from "./modules/billing";
import {
  createCustomersModule,
  mountCustomerEditRoutes,
  mountCustomerFilterRoutes,
  mountCustomerRoutes,
} from "./modules/customers";
import {
  createDispatchModule,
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
} from "./modules/dispatch";
import {
  createDocumentsModule,
  documentsQueueHandlers,
  mountInvoiceRoutes,
} from "./modules/documents";
import {
  createFilesModule,
  createStorageCleanup,
  mountFileRoutes,
  mountLogoPage,
} from "./modules/files";
import {
  createBusinessTimeZones,
  createIdentityModule,
  type EmailCodeStore,
  type LoginAttemptStore,
  mountIdentityRoutes,
  type SmsCodeStore,
  type UserLoginStore,
} from "./modules/identity";
import { createJobsModule, mountJobRoutes } from "./modules/jobs";
import { createLedgerModule, mountLedgerRoutes } from "./modules/ledger";
import {
  createMessagingModule,
  createReceiptAsks,
  type EmailLinks,
  messagingQueueHandlers,
  mountMessagingPages,
  mountMessagingRoutes,
  mountSendReceiptRoute,
  subscribeMessaging,
} from "./modules/messaging";
import { createSupportModule, mountSupportRoutes, subscribeSupport } from "./modules/support";
import { emailLinks, realAddress } from "./platform/config";
import { type Db, unavailableDb } from "./platform/db";
import { createEmailCap, emailCapOwner } from "./platform/email-cap";
import { createInMemoryEventBus } from "./platform/events";
import {
  type AppEnv,
  adminDoor,
  auth,
  createErrorHandler,
  gzipJson,
  limitBody,
  mountDocs,
  mountRoute,
  noStore,
  notFoundHandler,
  rateCap,
  requestContext,
  type TokenVerifier,
  type WebHost,
} from "./platform/http";
import type { Logger } from "./platform/logger";
import type { ErrorReporter } from "./platform/monitoring";
import { createOutboxDeliverer } from "./platform/outbox";
import { outsideTransaction } from "./platform/outside-transaction";
import { createQueueWorker } from "./platform/queue";
import {
  createAddressLimiter,
  createMemoryRateLimits,
  type RateLimits,
} from "./platform/rate-limit";

export interface AppDeps {
  logger: Logger;
  errorReporter: ErrorReporter;
  gcpProjectId?: string | undefined;
  verifyToken: TokenVerifier;
  /** Serve /docs and /openapi.json. Only when API_DOCS=on. */
  docs?: boolean;
  /** Not set: every call that needs the database answers 503 (no DATABASE_URL). */
  db?: Db;
  /** Not set: the fake keeps pushes in memory (server.ts picks the adapter from config). */
  push?: PushSender;
  /** B360: Expo receipts of kept push tickets; not set, the fake (reads none). */
  pushReceipts?: PushReceipts;
  /** Not set: the fake keeps emails in memory (server.ts picks the adapter from config). */
  email?: EmailSender;
  /** Not set: the fake keeps texts in memory (server.ts picks the adapter from config). */
  sms?: SmsProvider;
  /** Not set: the fake keeps workbooks in memory (server.ts passes the real writer). */
  spreadsheet?: SpreadsheetWriter;
  /** Not set: the fake keeps documents in memory (server.ts passes the real writer). */
  pdf?: PdfWriter;
  /** Not set: the fake signs links (server.ts picks the adapter from config). */
  storage?: FileStorage;
  /** Not set: the fake. The secret-key remover, given only to the storage cleanup job (B174). */
  storageRemover?: StorageRemover;
  /**
   * Not set: off, so no logo links are made and customers see the initials (B148). server.ts
   * passes the secret-key reader (B318); only the files module gets it, for the logo link and the
   * invoice PDF (B454).
   */
  logoReader?: LogoReader;
  /** Not set: the fake. The secret-key writer, given only to the queue handlers (B173, B410). */
  storageWriter?: StorageWriter;
  /** Not set: the fake answers a few fixed addresses (server.ts picks the adapter from config). */
  maps?: MapsProvider;
  /** Not set: the unavailable minter, so SMS code login answers 503 (deny by default). */
  sessionMinter?: SessionMinter;
  /** Not set: SMS codes and their limits live in Postgres (`db`). */
  smsCodes?: SmsCodeStore;
  /** Not set: emailed codes and their limits live in Postgres (`db`, B132). */
  emailCodes?: EmailCodeStore;
  /** Not set: login emails and password hashes live in Postgres (`db`, B132). */
  userLogins?: UserLoginStore;
  /** Not set: the password lockout lives in Postgres (`db`, B37). */
  loginAttempts?: LoginAttemptStore;
  /** Not set: the fake knows a few leaked passwords (server.ts picks the adapter from config). */
  leakedPasswords?: LeakedPasswords;
  /** The waits that hide if an email was sent (B468, B510). Not set: a real timer. */
  sleep?: (ms: number) => Promise<void>;
  /** TRUSTED_PROXY_COUNT. Not set: 1 (Cloud Run alone). */
  trustedProxyCount?: number;
  /** LIMITS_HMAC_SECRET. Not set (tests only): a random one, so counters last one process. */
  limitsHmacSecret?: string;
  /** RESERVED_NAMES_HMAC_SECRET (B37). Not set (tests only): a random one for this process. */
  reservedNamesHmacSecret?: string;
  /** Unsubscribe link key and public base (platform/config emailLinks). Not set (tests): emailLinks({}). */
  emailLinks?: EmailLinks;
  /** SUPPORT_EMAIL, where help-screen feedback goes (B327). Not set: saved, not emailed. */
  supportEmail?: string | undefined;
  /** Not set: counts in this process only (server.ts passes the Postgres store with a database). */
  rateLimits?: RateLimits;
  /** RATE_LIMIT_USER_PER_MINUTE. Not set: 300. */
  rateLimitUserPerMinute?: number;
  /** RATE_LIMIT_IP_PER_MINUTE. Not set: 1200. */
  rateLimitIpPerMinute?: number;
  /** The owner web and its /config.json (B107, WEB_DIR). Not set: no web pages. */
  web?: WebHost;
}

/**
 * Vendor ports refuse a call inside a transaction (B175): it would hold a pooled connection
 * while waiting on the network. Not set: the fakes. Spreadsheet and PDF writing are local,
 * not wrapped.
 */
function vendorPorts(deps: AppDeps, db: Db, billing: ReturnType<typeof createBillingModule>) {
  const businesses = createBusinessTimeZones(db);
  return {
    // Modules get only the counted maps, so no address search is paid without the check (B678).
    maps: outsideTransaction(
      "maps",
      createCountedMaps({
        maps: deps.maps ?? createFakeMapsProvider(),
        uses: billing,
        timeZoneOf: ({ userId, businessId }) => businesses.timeZone(userId, businessId),
        logger: deps.logger,
      }),
    ),
    sms: outsideTransaction("sms", deps.sms ?? createFakeSmsProvider()),
    push: outsideTransaction("push", deps.push ?? createFakePushSender()),
    email: outsideTransaction("email", deps.email ?? createFakeEmailSender()),
    storage: outsideTransaction("storage", deps.storage ?? createFakeFileStorage()),
    storageRemover: outsideTransaction(
      "storage remover",
      deps.storageRemover ?? createFakeFileStorage(),
    ),
    storageWriter: outsideTransaction(
      "storage writer",
      deps.storageWriter ?? createFakeFileStorage(),
    ),
    logoReader: outsideTransaction("logo reader", deps.logoReader ?? createOffLogoReader()),
    leakedPasswords: outsideTransaction(
      "leaked passwords",
      deps.leakedPasswords ?? createFakeLeakedPasswords(),
    ),
    sessions: outsideTransaction(
      "session minter",
      deps.sessionMinter ??
        createSessionMinter({}, { db, logger: deps.logger, errorReporter: deps.errorReporter }),
    ),
  };
}

/** Builds the HTTP app. Kept apart from server.ts so tests can call it without a port. */
export function createApp(deps: AppDeps) {
  const app = new Hono<AppEnv>();

  app.use(requestContext(deps.logger, deps.gcpProjectId));
  app.onError(createErrorHandler(deps.errorReporter));
  app.notFound(notFoundHandler);

  // Routes come from the contract in @jovi/shared (agent-os/standards/api/http-contract.md).
  // /health sits outside the /v1 and /auth middleware below on purpose (spec covers only those).
  mountRoute(app, getHealth, () => ({ status: "ok" as const }));
  if (deps.docs) mountDocs(app);
  // Cheap reads (B179): gzip outside everything else, so ETags hash the plain JSON; every answer
  // (errors too) is no-store unless the route says it rarely changes.
  for (const path of ["/v1/*", "/auth/*"]) {
    app.use(path, gzipJson());
    app.use(path, noStore());
  }
  // Before auth, so a junk body costs no token check (spec 2026-12-14-1030-body-limit).
  app.use("/v1/*", limitBody({ except: IMPORT_FILE_PATHS }));
  app.use("/auth/*", limitBody());
  // The broad cap (B178): per address on /auth and the public pages, per address and user on /v1
  // after auth, so a call with no or a bad token counts nothing. /health and /docs are never capped.
  const rateLimits = deps.rateLimits ?? createMemoryRateLimits();
  const trustedProxyCount = deps.trustedProxyCount ?? 1;
  const cap = rateCap({
    rateLimits,
    userPerMinute: deps.rateLimitUserPerMinute ?? 300,
    ipPerMinute: deps.rateLimitIpPerMinute ?? 1200,
    trustedProxyCount,
  });
  app.use("/auth/*", cap);
  // The public pages with no login (B125 unsubscribe, B126 receipt, B333 estimate, B654 job link): per address only.
  app.use("/email/*", cap);
  app.use("/r/*", cap);
  app.use("/e/*", cap);
  app.use("/j/*", cap);
  app.use("/logo/*", cap);
  // Every /v1 route needs a signed-in caller; each route then declares its permission.
  app.use("/v1/*", auth(deps.verifyToken));
  app.use("/v1/*", cap);
  // A file is big, so only a known caller may send one.
  for (const path of IMPORT_FILE_PATHS) {
    app.use(path, limitBody({ maxSize: MAX_IMPORT_BODY_BYTES }));
  }
  // Module routes go below auth: Hono runs middleware only for routes added after it.
  const db = deps.db ?? unavailableDb;
  // By path, so no admin route can forget it (B680).
  app.use("/v1/admin/*", adminDoor(db));
  // The one check and count of paid features: address search, customer emails, photos.
  const billing = createBillingModule({ db });
  const {
    maps,
    sms,
    push,
    email,
    storage,
    storageRemover,
    storageWriter,
    logoReader,
    sessions,
    leakedPasswords,
  } = vendorPorts(deps, db, billing);
  // The listeners. Events reach them only through the outbox, after the change commits (B76).
  const events = createInMemoryEventBus();
  const outbox = createOutboxDeliverer({
    db,
    bus: events,
    logger: deps.logger,
    errorReporter: deps.errorReporter,
  });
  // One count of the day's customer, invite and feedback emails, for every module (B467).
  const emailCap = createEmailCap({
    rateLimits,
    logger: deps.logger,
    errorReporter: deps.errorReporter,
    ownerOf: deps.db && emailCapOwner(deps.db),
  });
  // For listeners and queue handlers: they can wait when the provider's quota is used up (B526).
  const patientEmail = emailCap.waitOnQuota(email);
  const jobs = createJobsModule({
    db,
    maps,
    outbox,
    logger: deps.logger,
    rateLimits,
    files: createSpreadsheetReader(),
  });
  const links = deps.emailLinks ?? emailLinks({});
  const identity = createIdentityModule({
    db,
    jobTypes: jobs.jobTypes,
    logger: deps.logger,
    errorReporter: deps.errorReporter,
    sms,
    email,
    emailCap,
    webAddress: realAddress(links),
    sessions,
    smsCodes: deps.smsCodes,
    emailCodes: deps.emailCodes,
    userLogins: deps.userLogins,
    loginAttempts: deps.loginAttempts,
    leakedPasswords,
    sleep: deps.sleep,
    trustedProxyCount,
    limitsHmacSecret: deps.limitsHmacSecret ?? randomBytes(32).toString("hex"),
    reservedNamesHmacSecret: deps.reservedNamesHmacSecret ?? randomBytes(32).toString("hex"),
    verifyToken: deps.verifyToken,
    rateLimits,
    maps,
    // B295: the business search counts against the same per-caller Places limit as addresses.
    placesLimit: createAddressLimiter(rateLimits),
  });
  mountIdentityRoutes(app, identity);
  const customers = createCustomersModule({ db });
  // Before the others: GET /v1/customers/{customerId} would take its paths.
  mountCustomerFilterRoutes(app, customers);
  mountCustomerRoutes(app, customers);
  mountCustomerEditRoutes(app, customers);
  mountJobRoutes(app, jobs);
  const dispatch = createDispatchModule({
    db,
    outbox,
    rateLimits,
    publicApiUrl: links.publicApiUrl,
  });
  mountDispatchRoutes(app, dispatch);
  mountUnavailableRoutes(app, dispatch);
  mountFreeAtRoutes(app, dispatch);
  mountHandBackRoutes(app, dispatch);
  mountTakeBackRoutes(app, dispatch);
  mountPullBackRoutes(app, dispatch);
  mountJobLinkRoutes(app, dispatch);
  mountOpenLinkRoutes(app, dispatch);
  mountPassedJobRoutes(app, dispatch);
  mountLedgerRoutes(app, createLedgerModule({ db, outbox }));
  const analytics = createAnalyticsModule({
    db,
    searchJobs: jobs.searchJobs,
    businessNames: async (userId) => (await identity.listMyBusinesses(userId)).businesses,
    spreadsheet: deps.spreadsheet ?? createFakeSpreadsheetWriter(),
    storage,
  });
  mountInsightsRoutes(app, analytics);
  mountOwnerInsightsRoutes(app, analytics);
  mountOwnPayRoutes(app, analytics);
  mountReturningCustomersRoutes(app, analytics);
  mountMoneyToActOnRoutes(app, analytics);
  mountExportRoutes(app, analytics);
  mountExportQueueRoutes(app, analytics);
  mountArchiveRoutes(app, analytics);
  mountTechPayRoutes(app, analytics);
  mountExportCompareRoutes(app, analytics);
  mountSettleUpRoutes(app, analytics);
  mountGetStartedRoutes(app, analytics);
  const counting = { rateLimits, uses: billing, logger: deps.logger };
  const files = createFilesModule({ db, storage, logoReader, emailLinks: links, ...counting });
  const messaging = createMessagingModule({
    db,
    push,
    pushReceipts: outsideTransaction("pushReceipts", deps.pushReceipts ?? createFakePushReceipts()),
    email: patientEmail,
    emailCap,
    uses: billing,
    logger: deps.logger,
    errorReporter: deps.errorReporter,
    emailLinks: links,
    // The business logo (B148) comes from the files module's door.
    logoUrl: files.logoUrl,
    logoImageSources: files.logoImageSources,
  });
  mountMessagingRoutes(app, messaging);
  mountSendReceiptRoute(app, createReceiptAsks({ db, rateLimits, outbox }));
  // HTML pages for people with no login (B125), outside /v1 and its auth.
  mountMessagingPages(app, {
    ...messaging,
    decideEstimate: jobs.decideEstimate,
    errorReporter: deps.errorReporter,
  });
  // The page behind a job's link (B654), for a person with no login.
  mountDispatchPages(app, {
    ...dispatch,
    logoUrl: files.logoUrl,
    logoImageSources: files.logoImageSources,
    errorReporter: deps.errorReporter,
    trustedProxyCount,
  });
  mountFileRoutes(app, files);
  // The logo link in customer emails and the receipt page (B148), no login.
  mountLogoPage(app, files);
  subscribeMessaging(events, messaging);
  // Help-screen feedback (B327): the same email sender, to SUPPORT_EMAIL after the commit.
  const support = createSupportModule({
    db,
    rateLimits,
    email: patientEmail,
    emailCap,
    supportEmail: deps.supportEmail,
    logger: deps.logger,
    errorReporter: deps.errorReporter,
  });
  mountSupportRoutes(app, support);
  subscribeSupport(events, support);
  // The admin page (B681), behind adminDoor above.
  mountAdminRoutes(app, createAdminPage({ db, outbox }));
  // A paid feature used up its day (B679), a change on the admin page (B681): emails to us, not to
  // a business.
  const opsEmails = {
    db,
    email: patientEmail,
    emailCap,
    supportEmail: deps.supportEmail,
    logger: deps.logger,
    errorReporter: deps.errorReporter,
  };
  subscribeBilling(events, opsEmails);
  subscribeAdminChanges(events, { ...opsEmails, rateLimits });
  const documents = createDocumentsModule({ db, outbox, rateLimits });
  mountInvoiceRoutes(app, documents, { storage });
  // Last, so every API route above matches first (ADR 0021).
  deps.web?.mount(app);

  // Background work (B172). Modules add their handlers through index.ts.
  const queue = createQueueWorker({
    db,
    handlers: [
      ...messagingQueueHandlers(messaging),
      ...analyticsQueueHandlers(analytics, { writer: storageWriter, logger: deps.logger }),
      ...documentsQueueHandlers(documents, {
        pdf: deps.pdf ?? createFakePdfWriter(),
        writer: storageWriter,
        sendInvoiceEmail: messaging.sendInvoiceEmail,
        readInvoiceLogo: files.readInvoiceLogo,
        logger: deps.logger,
        errorReporter: deps.errorReporter,
      }),
      createStorageCleanup({ db, remover: storageRemover, logger: deps.logger }),
    ],
    logger: deps.logger,
    errorReporter: deps.errorReporter,
  });

  // server.ts starts the outbox and queue timers; tests start none.
  return Object.assign(app, { outbox, queue });
}

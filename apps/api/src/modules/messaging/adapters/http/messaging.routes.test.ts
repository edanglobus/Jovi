// Spec: agent-os/specs/2026-12-14-0900-notifications, quiet hours: 2026-12-14-2350-quiet-hours
import {
  type ApiError,
  apiRoutes,
  type ListedNotification,
  listedNotificationSchema,
  type Notification,
  type NotificationSetting,
  type RouteContract,
} from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakePushSender } from "../../../../integrations/push";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger, type Logger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const DAN = "0193b6a0-7c00-7000-8000-0000000000a3";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const TYPE = "0193b6a0-7c00-7000-8000-0000000000e1";
const CARLA = "0193b6a0-7c00-7000-8000-0000000000f1";
const AT = "2026-12-14T09:00:00.123456+00:00";
// The offer push words notify_offers answers (B208), and the push text made from them.
const words = { job_type: "Lockout", area: "Austin", urgent: false };
const text = { title: "New job offer", body: "Lockout · Austin" };

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["job.assign", "job.accept"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept"] } },
};

const row = (n: number, userId = ANN, readAt: string | null = null) => ({
  id: `0193b6a0-7c00-7000-8000-0000000000d${n}`,
  business_id: BUSINESS,
  user_id: userId,
  category: "job_offer",
  job_id: JOB,
  created_at: `2026-12-14T09:00:0${n}.123456+00:00`,
  read_at: readAt,
  // Senders add this one (B75): outside quiet hours.
  push: true,
  // The page function adds these two (B141).
  business_name: "Key Pro",
  job_title: "Car lockout" as string | null,
  // And these two, set only on job_closed rows (B218).
  job_number: null as number | null,
  amount_cents: null as number | null,
});
/** Ann's three notifications, newest first. */
const annRows = [3, 2, 1].map((n) => row(n));

const sentJob = {
  id: JOB,
  number: 1042,
  business_id: BUSINESS,
  customer_id: CARLA,
  job_type_id: TYPE,
  status: "offered",
  tech_id: null,
  address: "1 Main St, Austin",
  scheduled_at: null,
  urgent: true,
  quoted_price_cents: null,
  tax_basis_points: null,
  lead_source: null,
  notes: null,
  custom_fields: {},
  created_at: AT,
  stuck: false,
  duration_minutes: 60,
};

type Params = readonly unknown[];
const answers: Record<string, (params: Params) => unknown> = {
  notifications_page: ([business, beforeAt, , rows]) => {
    if (business === OTHER_BUSINESS) return { outcome: "not_found" };
    const after = annRows.filter((r) => beforeAt === null || r.created_at < String(beforeAt));
    return { outcome: "ok", notifications: after.slice(0, Number(rows)) };
  },
  mark_read: ([id]) =>
    id === annRows[0]?.id
      ? { outcome: "ok", notification: { ...annRows[0], read_at: AT } }
      : { outcome: "not_found" },
  settings_of: ([business]) =>
    business === OTHER_BUSINESS
      ? { outcome: "not_found" }
      : { outcome: "ok", settings: [{ category: "job_stuck", enabled: false }] },
  set_setting: ([business, category, enabled]) => {
    if (business === OTHER_BUSINESS) return { outcome: "not_found" };
    if (category === "job_offer") return { outcome: "locked" };
    return { outcome: "ok", enabled };
  },
  send_offers: () => ({
    outcome: "sent",
    job: sentJob,
    offers: [ANN, DAN].map((techId) => ({ tech_id: techId, sent_at: AT, state: "open" })),
    asked_tech_ids: [ANN, DAN],
    skipped: [],
  }),
  notify_offers: () => ({ outcome: "ok", notifications: [row(1, ANN), row(2, DAN)], words }),
};

/** `answer` swaps some database answers for one test only. */
function setup({ pushFails = false, answer = {} as typeof answers } = {}) {
  const table = { ...answers, ...answer };
  // The outbox (B76): add_event keeps the row, claim_events hands it out once.
  const waiting: unknown[] = [];
  const db = createFakeDb((text, params) => {
    if (text.includes("add_event")) {
      const [businessId, name, occurredAt, payload] = params;
      const id = "0193b6a0-7c00-7000-8000-0000000000e9";
      const parsed = typeof payload === "string" ? JSON.parse(payload) : payload;
      waiting.push({
        id,
        business_id: businessId,
        name,
        occurred_at: occurredAt,
        payload: parsed,
        attempts: 1,
      });
      return [{ answer: id, id, add_event: id }];
    }
    if (text.includes("claim_events")) return waiting.splice(0);
    if (text.includes("event_delivered") || text.includes("event_failed")) return [];
    const name =
      Object.keys(table).find((key) => text.includes(`messaging.${key}`)) ??
      Object.keys(table).find((key) => text.includes(key)) ??
      "";
    return [{ answer: table[name]?.(params) }];
  });
  const push = createFakePushSender();
  const errors: string[] = [];
  const logger = createLogger("fatal");
  const spy: Logger = { ...logger, error: (message) => errors.push(message), child: () => spy };
  const reporter = createFakeErrorReporter();
  const app = createApp({
    logger: spy,
    errorReporter: reporter,
    verifyToken: async (token) => {
      const found = callers[token];
      if (!found) throw new Error("unknown test token");
      return found;
    },
    db,
    push: pushFails
      ? {
          send: async () => {
            throw new Error("push down");
          },
        }
      : push,
  });
  const call = (method: string, path: string, token = "ann", body?: unknown) =>
    app.request(path, {
      method,
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  return { call, db, push, errors, reporter };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("GET /v1/notifications", () => {
  it("given a user, when they list notifications, then they get 200 with a page, newest first, each with its job id, and a cursor", async () => {
    const { call, db } = setup();

    const first = await call("GET", "/v1/notifications?limit=2");
    expect(first.status).toBe(200);
    const page = (await first.json()) as { items: Notification[]; nextCursor: string | null };
    expect(page.items.map((n) => n.id)).toEqual([annRows[0]?.id, annRows[1]?.id]);
    expect(page.items[0]).toEqual({
      id: annRows[0]?.id,
      businessId: BUSINESS,
      category: "job_offer",
      jobId: JOB,
      createdAt: "2026-12-14T09:00:03.123Z",
      readAt: null,
      businessName: "Key Pro",
      jobTitle: "Car lockout",
      jobNumber: null,
      amountCents: null,
      exportId: null,
      addedJob: null,
      jobChange: null,
    });
    expect(page.nextCursor).not.toBeNull();
    expect(db.calls[0]?.params[0]).toBeNull();

    const next = await call("GET", `/v1/notifications?limit=2&cursor=${page.nextCursor}`);
    const rest = (await next.json()) as { items: Notification[]; nextCursor: string | null };
    expect(rest.items.map((n) => n.id)).toEqual([annRows[2]?.id]);
    expect(rest.nextCursor).toBeNull();
  });

  it("given notifications with a business name and job title, when the list is asked, then each item answers businessName and jobTitle as the database gave them, and the answer matches the contract", async () => {
    const { call } = setup();

    const response = await call("GET", "/v1/notifications?limit=2");

    const page = (await response.json()) as { items: ListedNotification[] };
    expect(page.items.map((n) => [n.businessName, n.jobTitle])).toEqual([
      ["Key Pro", "Car lockout"],
      ["Key Pro", "Car lockout"],
    ]);
    for (const item of page.items) expect(() => listedNotificationSchema.parse(item)).not.toThrow();
  });

  it("given a notification the caller may no longer see the job of, when the list is asked, then jobTitle is null and the rest is unchanged", async () => {
    const hidden = annRows.map((r) => ({ ...r, job_title: null }));
    const { call } = setup({
      answer: { notifications_page: () => ({ outcome: "ok", notifications: hidden }) },
    });

    const response = await call("GET", "/v1/notifications?limit=2");

    const page = (await response.json()) as { items: ListedNotification[] };
    expect(page.items[0]).toEqual({
      id: annRows[0]?.id,
      businessId: BUSINESS,
      category: "job_offer",
      jobId: JOB,
      createdAt: "2026-12-14T09:00:03.123Z",
      readAt: null,
      businessName: "Key Pro",
      jobTitle: null,
      jobNumber: null,
      amountCents: null,
      exportId: null,
      addedJob: null,
      jobChange: null,
    });
  });

  it("Given `job_closed` rows from the database, when the list is asked, then each item answers `jobNumber` and `amountCents` as the database gave them, and matches the contract", async () => {
    const closed = [
      { ...row(2, OLIVE), category: "job_closed", job_number: 1042, amount_cents: 18500 },
      { ...row(1, OLIVE), category: "job_closed", job_number: 1041, amount_cents: null },
    ];
    const { call } = setup({
      answer: { notifications_page: () => ({ outcome: "ok", notifications: closed }) },
    });

    const response = await call("GET", "/v1/notifications?limit=2");

    const page = (await response.json()) as { items: ListedNotification[] };
    expect(page.items.map((n) => [n.category, n.jobNumber, n.amountCents])).toEqual([
      ["job_closed", 1042, 18500],
      ["job_closed", 1041, null],
    ]);
    for (const item of page.items) expect(() => listedNotificationSchema.parse(item)).not.toThrow();
  });

  it("given a business filter the caller is not in, when they list, then the answer is 404", async () => {
    const { call, db } = setup();
    const response = await call("GET", `/v1/notifications?businessId=${OTHER_BUSINESS}`);
    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls).toHaveLength(0);
  });

  it("given a broken cursor, when they list, then the answer is 400", async () => {
    const { call } = setup();
    const response = await call("GET", "/v1/notifications?cursor=nope");
    expect(response.status).toBe(400);
  });
});

describe("POST /v1/notifications/{notificationId}/read", () => {
  it("given their notification, when they mark it read, then the answer is 200 with readAt; another person's is 404", async () => {
    const { call } = setup();

    const mine = await call("POST", `/v1/notifications/${annRows[0]?.id}/read`);
    expect(mine.status).toBe(200);
    const { notification } = (await mine.json()) as { notification: Notification };
    expect(notification.readAt).toBe("2026-12-14T09:00:00.123Z");

    const other = await call("POST", `/v1/notifications/${annRows[1]?.id}/read`);
    expect(other.status).toBe(404);
  });
});

// Spec: agent-os/specs/2026-12-23-1332-estimate-approve-page
describe("A kind this API does not know (B527)", () => {
  it("Given a notice of a kind this API does not know, when the list is read, then it is left out, the rest come, and the next page follows", async () => {
    const rows = annRows.map((r, i) => (i === 1 ? { ...r, category: "brand_new" } : r));
    const { call } = setup({
      answer: {
        notifications_page: ([, beforeAt]) => ({
          outcome: "ok",
          notifications: rows.filter((r) => !beforeAt || r.created_at < String(beforeAt)),
        }),
      },
    });

    const first = await call("GET", "/v1/notifications?limit=2");
    const page = (await first.json()) as { items: Notification[]; nextCursor: string | null };
    const next = await call("GET", `/v1/notifications?limit=2&cursor=${page.nextCursor}`);

    expect(first.status).toBe(200);
    expect(page.items.map((n) => n.id)).toEqual([rows[0]?.id]);
    expect(await next.json()).toMatchObject({ items: [{ id: rows[2]?.id }], nextCursor: null });
  });

  it("Given such a kind, when the settings are read, then the rest come; when that notice is marked read, then it answers 404", async () => {
    const { call } = setup({
      answer: {
        settings_of: () => ({
          outcome: "ok",
          settings: [
            { category: "brand_new", enabled: false },
            { category: "job_stuck", enabled: false },
          ],
        }),
        mark_read: () => ({ outcome: "ok", notification: { ...row(1), category: "brand_new" } }),
      },
    });

    const settings = await call("GET", `/v1/notification-settings?businessId=${BUSINESS}`);
    const read = await call("POST", `/v1/notifications/${annRows[0]?.id}/read`);

    const body = (await settings.json()) as { settings: { category: string; enabled: boolean }[] };
    expect(body.settings.filter((s) => !s.enabled).map((s) => s.category)).toEqual(["job_stuck"]);
    expect(body.settings.map((s) => s.category)).not.toContain("brand_new");
    expect(read.status).toBe(404);
  });
});

describe("notification settings", () => {
  it("given a user, when they get settings for a business, then every category comes with audience, enabled and locked, and job_offer is locked on", async () => {
    const { call } = setup();
    const response = await call("GET", `/v1/notification-settings?businessId=${BUSINESS}`);
    expect(response.status).toBe(200);
    const { settings } = (await response.json()) as { settings: NotificationSetting[] };
    // 17 switches: offer_canceled (B219) follows job_changed (B257).
    expect(settings).toHaveLength(17);
    expect(settings[0]).toEqual({
      category: "job_offer",
      audience: "tech",
      enabled: true,
      locked: true,
    });
    expect(settings.find((s) => s.category === "job_stuck")).toEqual({
      category: "job_stuck",
      audience: "owner",
      enabled: false,
      locked: false,
    });
    expect(settings.filter((s) => s.locked).map((s) => s.category)).toEqual(["job_offer"]);
  });

  it("given a category, when they turn it off, then the answer is 200 with enabled false; job_offer is 409 category_locked; an unknown category is 400", async () => {
    const { call } = setup();
    const body = { businessId: BUSINESS, enabled: false };

    const off = await call("PUT", "/v1/notification-settings/job_closed", "ann", body);
    expect(off.status).toBe(200);
    expect(await off.json()).toEqual({
      setting: { category: "job_closed", audience: "owner", enabled: false, locked: false },
    });

    const locked = await call("PUT", "/v1/notification-settings/job_offer", "ann", body);
    expect(locked.status).toBe(409);
    expect((await errorOf(locked)).code).toBe("category_locked");

    const unknown = await call("PUT", "/v1/notification-settings/spam", "ann", body);
    expect(unknown.status).toBe(400);
  });

  // B257. Spec: agent-os/specs/2026-12-18-2115-offer-canceled-switch
  it("Given a signed-in tech, when `GET /v1/notification-settings` is sent, then the answer lists 17 categories and none is `offer_canceled`", async () => {
    const { call } = setup();

    const response = await call("GET", `/v1/notification-settings?businessId=${BUSINESS}`);

    expect(response.status).toBe(200);
    const { settings } = (await response.json()) as { settings: NotificationSetting[] };
    expect(settings).toHaveLength(17);
    expect(settings.map((s) => s.category)).not.toContain("offer_canceled");
  });

  it("Given a signed-in tech, when `PUT /v1/notification-settings/offer_canceled` is sent, then the answer is 400 `validation_failed` and nothing is saved", async () => {
    const { call, db } = setup();

    const response = await call("PUT", "/v1/notification-settings/offer_canceled", "ann", {
      businessId: BUSINESS,
      enabled: false,
    });

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(db.calls).toHaveLength(0);
  });

  it("given a business the caller is not in, when they get or change its settings, then the answer is 404", async () => {
    const { call, db } = setup();
    const read = await call("GET", `/v1/notification-settings?businessId=${OTHER_BUSINESS}`);
    const change = await call("PUT", "/v1/notification-settings/job_closed", "ann", {
      businessId: OTHER_BUSINESS,
      enabled: false,
    });
    expect([read.status, change.status]).toEqual([404, 404]);
    expect(db.calls).toHaveLength(0);
  });
});

// Spec: agent-os/specs/2026-12-15-1025-hand-back (B115, "Owner notice")
describe("notification settings for hand-backs (B115)", () => {
  it("given the notification settings, when an owner reads them, then `job_handed_back` is listed for the owner, on by default, and can be turned off", async () => {
    const { call } = setup();

    const read = await call("GET", `/v1/notification-settings?businessId=${BUSINESS}`, "olive");
    const off = await call("PUT", "/v1/notification-settings/job_handed_back", "olive", {
      businessId: BUSINESS,
      enabled: false,
    });

    expect(read.status).toBe(200);
    const { settings } = (await read.json()) as { settings: NotificationSetting[] };
    expect(settings.find((s) => s.category === "job_handed_back")).toEqual({
      category: "job_handed_back",
      audience: "owner",
      enabled: true,
      locked: false,
    });
    expect(off.status).toBe(200);
    expect(await off.json()).toEqual({
      setting: { category: "job_handed_back", audience: "owner", enabled: false, locked: false },
    });
  });
});

// Spec: agent-os/specs/2026-12-27-2050-notice-facts
describe("the job a notice is about (B886)", () => {
  it("Given a row with job facts, when the list is asked, then `job` has the town, the time, urgent and the first name; a database from before leaves it out", async () => {
    const job = {
      job_type: "Rekey",
      area: "Austin",
      scheduled_at: "2026-12-28T21:00:00+00:00",
      urgent: true,
      tech_first_name: "Dana",
    };
    const { call } = setup({
      answer: {
        notifications_page: () => ({
          outcome: "ok",
          notifications: [
            { ...row(3, OLIVE), job },
            { ...row(2, OLIVE), job: null },
            row(1, OLIVE),
          ],
        }),
      },
    });

    const response = await call("GET", "/v1/notifications", "olive");

    const { items } = (await response.json()) as { items: ListedNotification[] };
    expect(items.map((n) => n.job)).toEqual([
      {
        area: "Austin",
        scheduledAt: "2026-12-28T21:00:00.000Z",
        urgent: true,
        techFirstName: "Dana",
      },
      null,
      undefined,
    ]);
  });
});

// Spec: agent-os/specs/2026-12-23-0032-tech-adds-job (B435, "The owner's notice")
describe("the notice of a job a tech added (B435)", () => {
  const listed = async (added: unknown) => {
    const { call } = setup({
      answer: {
        notifications_page: () => ({
          outcome: "ok",
          notifications: [
            { ...row(3, OLIVE), category: "job_added", job_title: "Rekey", added_job: added },
            row(2, OLIVE),
          ],
        }),
      },
    });
    const response = await call("GET", "/v1/notifications", "olive");
    expect(response.status, await response.clone().text()).toBe(200);
    return ((await response.json()) as { items: ListedNotification[] }).items;
  };

  it("Given a `job_added` row from the database, when the list is asked, then it answers `addedJob` with the tech's name, the start and the open job flag, and every other row has null", async () => {
    const items = await listed({
      tech_name: "Ann",
      starts_at: "2026-12-14T10:00:00+00:00",
      customer_has_open_job: true,
    });

    expect(items.map((n) => [n.category, n.jobTitle, n.addedJob])).toEqual([
      [
        "job_added",
        "Rekey",
        { techName: "Ann", startsAt: "2026-12-14T10:00:00.000Z", customerHasOpenJob: true },
      ],
      ["job_offer", "Car lockout", null],
    ]);
  });

  it("Given a person who can't see all jobs any more reads an old notice, then `addedJob` is null", async () => {
    const items = await listed(null);

    expect(items[0]?.category).toBe("job_added");
    expect(items[0]?.addedJob).toBeNull();
  });

  it("given the notification settings, when an owner reads them, then `job_added` is listed for the owner, on by default, and can be turned off", async () => {
    const { call } = setup();

    const read = await call("GET", `/v1/notification-settings?businessId=${BUSINESS}`, "olive");
    const off = await call("PUT", "/v1/notification-settings/job_added", "olive", {
      businessId: BUSINESS,
      enabled: false,
    });

    const { settings } = (await read.json()) as { settings: NotificationSetting[] };
    expect(settings.find((s) => s.category === "job_added")).toEqual({
      category: "job_added",
      audience: "owner",
      enabled: true,
      locked: false,
    });
    expect(off.status).toBe(200);
  });
});

// Spec: agent-os/specs/2026-12-15-2200-fix-request-notices (B197, "API")
describe("notification settings for fix requests (B197)", () => {
  it("Given the notification settings, when an owner reads them, then `fix_requested` is listed for the owner, on by default, and can be turned off; a tech's list has `fix_answered`, on by default, and can be turned off", async () => {
    const { call } = setup();
    const body = { businessId: BUSINESS, enabled: false };

    const read = await call("GET", `/v1/notification-settings?businessId=${BUSINESS}`, "olive");
    const ownerOff = await call("PUT", "/v1/notification-settings/fix_requested", "olive", body);
    const techOff = await call("PUT", "/v1/notification-settings/fix_answered", "ann", body);

    expect(read.status).toBe(200);
    const { settings } = (await read.json()) as { settings: NotificationSetting[] };
    expect(settings.find((s) => s.category === "fix_requested")).toEqual({
      category: "fix_requested",
      audience: "owner",
      enabled: true,
      locked: false,
    });
    expect(settings.find((s) => s.category === "fix_answered")).toEqual({
      category: "fix_answered",
      audience: "tech",
      enabled: true,
      locked: false,
    });
    expect(ownerOff.status).toBe(200);
    expect(await ownerOff.json()).toEqual({
      setting: { category: "fix_requested", audience: "owner", enabled: false, locked: false },
    });
    expect(techOff.status).toBe(200);
    expect(await techOff.json()).toEqual({
      setting: { category: "fix_answered", audience: "tech", enabled: false, locked: false },
    });
  });
});

describe("sending job offers", () => {
  it("given offers sent to two techs, when the offer route answers, then each tech got one push with the job id, and their center holds the notification", async () => {
    const { call, push, db } = setup();

    const response = await call("POST", `/v1/jobs/${JOB}/offers`, "olive", {
      businessId: BUSINESS,
    });

    expect(response.status).toBe(201);
    expect(push.sent).toEqual([
      {
        userId: ANN,
        businessId: BUSINESS,
        notificationId: row(1).id,
        category: "job_offer",
        jobId: JOB,
        text,
      },
      {
        userId: DAN,
        businessId: BUSINESS,
        notificationId: row(2).id,
        category: "job_offer",
        jobId: JOB,
        text,
      },
    ]);
    const notify = db.calls.find((c) => c.text.includes("messaging.notify_offers"));
    expect(notify).toMatchObject({ userId: OLIVE, params: [BUSINESS, JOB] });
  });

  it("given the push adapter fails, when offers are sent, then the offer route still answers 201 and the failure is logged", async () => {
    const { call, errors, reporter } = setup({ pushFails: true });

    const response = await call("POST", `/v1/jobs/${JOB}/offers`, "olive", {
      businessId: BUSINESS,
    });

    expect(response.status).toBe(201);
    expect(errors).toContain("push failed");
    expect(reporter.captured.map((c) => c.context.eventName)).toEqual(["OffersSent", "OffersSent"]);
  });
});

describe("quiet hours and availability contract (B75)", () => {
  it("given the contract, when the new routes are read, then getQuietHours and setQuietHours are GET/PUT /v1/quiet-hours (signed_in), and getAvailability and setAvailability are GET/PUT /v1/availability (job.accept), with the errors in shape.md", () => {
    const wanted = ["getQuietHours", "setQuietHours", "getAvailability", "setAvailability"];

    const found = (apiRoutes as readonly RouteContract[]).filter((route) =>
      wanted.includes(route.id),
    );

    expect(
      found.map((route) => [
        route.id,
        route.method,
        route.path,
        route.access,
        (route.errors ?? []).map((error) => `${error.status} ${error.code}`),
      ]),
    ).toEqual([
      [
        "getAvailability",
        "get",
        "/v1/availability",
        "job.accept",
        ["400 validation_failed", "404 not_found"],
      ],
      [
        "setAvailability",
        "put",
        "/v1/availability",
        "job.accept",
        ["400 validation_failed", "404 not_found"],
      ],
      [
        "getQuietHours",
        "get",
        "/v1/quiet-hours",
        "signed_in",
        ["400 validation_failed", "404 not_found"],
      ],
      [
        "setQuietHours",
        "put",
        "/v1/quiet-hours",
        "signed_in",
        ["400 validation_failed", "404 not_found"],
      ],
    ]);
  });
});

describe("quiet hours (B75)", () => {
  it("given a time not HH:MM or end equal to start, when quiet hours are put, then 400 validation_failed", async () => {
    const { call, db } = setup();
    const put = (quietHours: unknown) =>
      call("PUT", "/v1/quiet-hours", "ann", { businessId: BUSINESS, quietHours });

    const answers = [
      await put({ start: "7:00", end: "22:00" }),
      await put({ start: "22:00", end: "24:00" }),
      await put({ start: "22:00", end: "22:00" }),
    ];

    expect(answers.map((a) => a.status)).toEqual([400, 400, 400]);
    for (const answer of answers) expect((await errorOf(answer)).code).toBe("validation_failed");
    expect(db.calls).toHaveLength(0);
  });

  it("given a business the caller is not in, when they get or put quiet hours, then 404", async () => {
    const { call, db } = setup();

    const read = await call("GET", `/v1/quiet-hours?businessId=${OTHER_BUSINESS}`);
    const change = await call("PUT", "/v1/quiet-hours", "ann", {
      businessId: OTHER_BUSINESS,
      quietHours: { start: "22:00", end: "07:00" },
    });

    expect([read.status, change.status]).toEqual([404, 404]);
    // "Not found" from the member check, not "No such route".
    for (const answer of [read, change]) {
      expect(await errorOf(answer)).toMatchObject({ code: "not_found", message: "Not found" });
    }
    expect(db.calls).toHaveLength(0);
  });
});

describe("sending job offers in quiet hours (B75)", () => {
  it("given offers to two techs where one is in quiet hours and the job is not urgent, when the offer route answers, then only the other tech got a push and both centers hold the notification", async () => {
    const quiet = { ...row(1, ANN), push: false };
    const awake = { ...row(2, DAN), push: true };
    const { call, db, push } = setup({
      answer: { notify_offers: () => ({ outcome: "ok", notifications: [quiet, awake], words }) },
    });

    const response = await call("POST", `/v1/jobs/${JOB}/offers`, "olive", {
      businessId: BUSINESS,
    });

    expect(response.status).toBe(201);
    expect(push.sent).toEqual([
      {
        userId: DAN,
        businessId: BUSINESS,
        notificationId: awake.id,
        category: "job_offer",
        jobId: JOB,
        text,
      },
    ]);
    // notify_offers saves a center row for every picked tech; push false only skips the push.
    const saves = db.calls.filter((c) => c.text.includes("messaging.notify_offers"));
    expect(saves).toEqual([expect.objectContaining({ userId: OLIVE, params: [BUSINESS, JOB] })]);
  });
});

// B173 acceptance "Notify the requester": the center list and the settings list.
// Spec: agent-os/specs/2026-12-20-1910-large-export-queue
describe("export_ready in the center", () => {
  const EXPORT = "0193b6a0-7c00-7000-8000-0000000000e7";

  it("LE23. Given the requester lists notifications, when an `export_ready` row is there, then it has `exportId` set, and every other row has `exportId` null", async () => {
    const rows = [
      {
        ...row(3, OLIVE),
        category: "export_ready",
        job_id: null,
        job_title: null,
        export_id: EXPORT,
      },
      { ...row(2, OLIVE), export_id: null },
    ];
    const { call } = setup({
      answer: { notifications_page: () => ({ outcome: "ok", notifications: rows }) },
    });

    const response = await call("GET", "/v1/notifications?limit=2", "olive");

    expect(response.status).toBe(200);
    const page = (await response.json()) as {
      items: (ListedNotification & { exportId?: unknown })[];
    };
    expect(page.items.map((n) => [n.category, n.jobId, n.exportId])).toEqual([
      ["export_ready", null, EXPORT],
      ["job_offer", JOB, null],
    ]);
    for (const item of page.items) expect(() => listedNotificationSchema.parse(item)).not.toThrow();
  });

  it("LE24. Given the settings list, when it is read, then `export_ready` has no switch", async () => {
    const { call } = setup();

    const list = await call("GET", `/v1/notification-settings?businessId=${BUSINESS}`, "olive");
    const put = await call("PUT", "/v1/notification-settings/export_ready", "olive", {
      businessId: BUSINESS,
      enabled: false,
    });

    expect(list.status).toBe(200);
    const { settings } = (await list.json()) as { settings: NotificationSetting[] };
    expect(settings.map((s) => s.category)).not.toContain("export_ready");
    expect(put.status).toBe(400);
    expect(listedNotificationSchema.shape).toHaveProperty("exportId");
  });
});

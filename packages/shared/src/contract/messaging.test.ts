// Spec: agent-os/specs/2026-12-14-0900-notifications
import { describe, expect, it, vi } from "vitest";
import {
  apiRoutes,
  createApiClient,
  listedNotificationSchema,
  listNotificationSettings,
  listNotifications,
  lockedNotificationCategories,
  noSwitchNotificationCategories,
  notificationAudience,
  notificationCategories,
  notificationSwitches,
  notificationSwitchOf,
  pageRoutes,
  pushChannelOf,
  pushChannels,
  readNotification,
  setNotificationSetting,
} from "../index";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";

describe("messaging contract", () => {
  it("given the contract, when the notification switches are read, then new_device_login is a category with no switch", () => {
    const categories = notificationCategories as readonly string[];

    const switches = notificationSwitches as readonly string[];

    expect(categories).toContain("new_device_login");
    expect(noSwitchNotificationCategories).toEqual(["new_device_login", "export_ready"]);
    expect(switches).not.toContain("new_device_login");
    expect(notificationAudience.new_device_login).toBe("everyone");
  });

  it("given product spec F17, when the categories are read, then tech and owner ones are there and only job_offer is locked", () => {
    expect(notificationCategories).toEqual([
      "job_offer",
      "job_reminder",
      "job_changed",
      "week_closed",
      "fix_answered",
      "offer_canceled",
      "job_taken",
      "job_not_taken",
      "job_handed_back",
      "fix_requested",
      "job_closed",
      "job_stuck",
      "job_added",
      "invoice_email_failed",
      "estimate_email_failed",
      "evening_summary",
      "settle_up_day",
      "estimate_approved",
      "estimate_declined",
      "new_device_login",
      "export_ready",
    ]);
    expect(notificationAudience.job_offer).toBe("tech");
    expect(notificationAudience.job_closed).toBe("owner");
    expect(lockedNotificationCategories).toEqual(["job_offer"]);
  });

  // B197. Spec: agent-os/specs/2026-12-15-2200-fix-request-notices
  it("Given product spec F17, when the categories are read, then `fix_requested` is an owner category and `fix_answered` a tech category, and only `job_offer` is locked", () => {
    const audience: Record<string, string> = notificationAudience;

    const categories: readonly string[] = notificationCategories;

    expect(categories).toContain("fix_requested");
    expect(categories).toContain("fix_answered");
    expect(audience.fix_requested).toBe("owner");
    expect(audience.fix_answered).toBe("tech");
    expect(lockedNotificationCategories).toEqual(["job_offer"]);
  });

  // B219. Spec: agent-os/specs/2026-12-18-1900-cancel-tells-offered
  it("Given product spec F17, when the categories are read, then `offer_canceled` is a tech category and only `job_offer` is locked", () => {
    const audience: Record<string, string> = notificationAudience;

    const categories: readonly string[] = notificationCategories;

    expect(categories).toContain("offer_canceled");
    expect(audience.offer_canceled).toBe("tech");
    expect(lockedNotificationCategories).toEqual(["job_offer"]);
  });

  // B257. Spec: agent-os/specs/2026-12-18-2115-offer-canceled-switch
  it("Given product spec F17 and B257, when the switches are read, then `offer_canceled` follows `job_changed` and has no switch of its own", () => {
    const switches: readonly string[] = notificationSwitches;

    expect(notificationSwitchOf).toEqual({ offer_canceled: "job_changed" });
    expect(switches).not.toContain("offer_canceled");
    // B262, B173: new_device_login and export_ready have no switch at all.
    expect(switches).toEqual(
      notificationCategories.filter(
        (c) => c !== "offer_canceled" && c !== "new_device_login" && c !== "export_ready",
      ),
    );
    expect(setNotificationSetting.params.safeParse({ category: "offer_canceled" }).success).toBe(
      false,
    );
  });

  // B435. Spec: agent-os/specs/2026-12-23-0032-tech-adds-job
  it("given a tech can add a job, when the categories are read, then `job_added` is an owner category with its own switch", () => {
    const audience: Record<string, string> = notificationAudience;

    const switches: readonly string[] = notificationSwitches;

    expect(audience.job_added).toBe("owner");
    expect(switches).toContain("job_added");
    expect(lockedNotificationCategories).toEqual(["job_offer"]);
  });

  // B451. Spec: agent-os/specs/2026-12-23-0321-invoice-email-failed
  it("Given the categories, when they are read, then `invoice_email_failed` is an owner category with its own switch and push channel `jobs`", () => {
    const audience: Record<string, string> = notificationAudience;
    const switches: readonly string[] = notificationSwitches;
    const channels: Record<string, string> = pushChannelOf;

    expect(audience.invoice_email_failed).toBe("owner");
    expect(switches).toContain("invoice_email_failed");
    expect(channels.invoice_email_failed).toBe("jobs");
    expect(lockedNotificationCategories).toEqual(["job_offer"]);
  });

  // B532. Spec: agent-os/specs/2026-12-23-2155-estimate-email-failed
  it("Given an `estimate_email_failed` notice, when the categories are read, then it is an owner category with its own switch and push channel `jobs`", () => {
    const audience: Record<string, string> = notificationAudience;
    const switches: readonly string[] = notificationSwitches;
    const channels: Record<string, string> = pushChannelOf;

    expect(audience.estimate_email_failed).toBe("owner");
    expect(switches).toContain("estimate_email_failed");
    expect(channels.estimate_email_failed).toBe("jobs");
    expect(lockedNotificationCategories).toEqual(["job_offer"]);
  });

  // B809. Spec: agent-os/specs/2026-12-26-2340-settle-up-day-reminder
  it("Given the categories, when they are read, then `settle_up_day` is an owner category with its own switch, on the push channel `updates`", () => {
    const audience: Record<string, string> = notificationAudience;
    const switches: readonly string[] = notificationSwitches;
    const channels: Record<string, string> = pushChannelOf;

    expect(audience.settle_up_day).toBe("owner");
    expect(switches).toContain("settle_up_day");
    expect(channels.settle_up_day).toBe("updates");
    expect(lockedNotificationCategories).toEqual(["job_offer"]);
  });

  // B333. Spec: agent-os/specs/2026-12-23-1332-estimate-approve-page
  it("Given the categories, when they are read, then `estimate_approved` and `estimate_declined` have audience `everyone`, their own switch and push channel `jobs`", () => {
    const audience: Record<string, string> = notificationAudience;
    const switches: readonly string[] = notificationSwitches;
    const channels: Record<string, string> = pushChannelOf;

    for (const category of ["estimate_approved", "estimate_declined"]) {
      expect(audience[category]).toBe("everyone");
      expect(switches).toContain(category);
      expect(channels[category]).toBe("jobs");
    }
    expect(lockedNotificationCategories).toEqual(["job_offer"]);
  });

  it("given a `job_added` row, when it is parsed, then `addedJob` holds the tech's name, the start and the open job flag only, never a customer", () => {
    const row = {
      id: BUSINESS,
      businessId: BUSINESS,
      category: "job_added",
      jobId: BUSINESS,
      createdAt: "2026-12-23T10:00:00.000Z",
      readAt: null,
      businessName: "Key Pro",
      jobTitle: "Rekey",
      jobNumber: null,
      amountCents: null,
      exportId: null,
    };
    const addedJob = {
      techName: "Ann",
      startsAt: "2026-12-23T12:00:00.000Z",
      customerHasOpenJob: true,
    };

    const parsed = listedNotificationSchema.parse({
      ...row,
      addedJob: { ...addedJob, customerName: "Carla", phone: "+15551234567" },
    });

    expect(parsed.addedJob).toEqual(addedJob);
    expect(listedNotificationSchema.parse({ ...row, addedJob: null }).addedJob).toBeNull();
  });

  it("given no business, when the list query is parsed, then it passes with the page defaults", () => {
    expect(listNotifications.query.parse({})).toEqual({ limit: 25 });
    expect(listNotifications.query.parse({ businessId: BUSINESS })).toEqual({
      businessId: BUSINESS,
      limit: 25,
    });
  });

  it("given an unknown category, when the setting path is parsed, then it fails", () => {
    expect(setNotificationSetting.params.safeParse({ category: "job_closed" }).success).toBe(true);
    expect(setNotificationSetting.params.safeParse({ category: "spam" }).success).toBe(false);
    expect(setNotificationSetting.body.safeParse({ businessId: BUSINESS }).success).toBe(false);
  });

  it("given the route list, when it is read, then the four messaging routes are signed-in only", () => {
    for (const route of [
      listNotifications,
      readNotification,
      listNotificationSettings,
      setNotificationSetting,
    ]) {
      expect(apiRoutes).toContain(route);
      expect(route.access).toBe("signed_in");
    }
  });
});

// B125 pages. Spec: agent-os/specs/2026-12-15-1950-email-unsubscribe
describe("page contract (B125)", () => {
  it("Given pageRoutes, when they are read, then each is outside /v1 and /auth, kebab-case, and no id or method and path is also an API route", () => {
    const apiIds = new Set<string>(apiRoutes.map((route) => route.id));
    const apiKeys = new Set<string>(apiRoutes.map((route) => `${route.method} ${route.path}`));

    const problems = pageRoutes.flatMap((page) => [
      ...(page.path.startsWith("/v1/") || page.path.startsWith("/auth/")
        ? [`${page.id} path`]
        : []),
      ...(/^(\/([a-z0-9]+(-[a-z0-9]+)*|\{[a-z][A-Za-z0-9]*\}))+$/.test(page.path)
        ? []
        : [`${page.id} not kebab-case`]),
      ...(apiIds.has(page.id) ? [`${page.id} id clash`] : []),
      ...(apiKeys.has(`${page.method} ${page.path}`) ? [`${page.id} route clash`] : []),
    ]);

    expect(pageRoutes.map((page) => page.id)).toEqual([
      "showUnsubscribe",
      "confirmUnsubscribe",
      "showReceipt",
      "showEstimate",
      "answerEstimate",
      "showBusinessLogo",
      "showJobLink",
      "acceptJobLink",
      "declineJobLink",
      "moveJobLink",
      "showGiveBack",
      "giveBackJobLink",
      "showCloseJobLink",
      "reopenCheckJobLink",
      "checkCloseJobLink",
      "closeJobLink",
      "askJobLink",
      "withdrawJobLink",
    ]);
    expect(problems).toEqual([]);
  });
});

// B173 acceptance "Notify the requester", contract side.
// Spec: agent-os/specs/2026-12-20-1910-large-export-queue
describe("messaging contract: export_ready", () => {
  it("LE24. Given the settings list, when it is read, then `export_ready` has no switch", () => {
    const categories: readonly string[] = notificationCategories;

    const switches: readonly string[] = notificationSwitches;

    expect(categories).toContain("export_ready");
    expect(noSwitchNotificationCategories as readonly string[]).toContain("export_ready");
    expect(switches).not.toContain("export_ready");
    // Anyone with export.run may queue one, not only an owner.
    expect((notificationAudience as Record<string, string>).export_ready).toBe("everyone");
    expect(setNotificationSetting.params.safeParse({ category: "export_ready" }).success).toBe(
      false,
    );
  });
});

// B511. Spec: agent-os/specs/2026-12-23-1150-unknown-notice
const id = (end: string) => `0193b6a0-7c00-7000-8000-0000000000${end}`;

const sentRow = (over: Record<string, unknown> = {}) => ({
  id: id("d1"),
  businessId: BUSINESS,
  category: "job_taken",
  jobId: id("c1"),
  createdAt: "2026-12-23T10:00:00.000Z",
  readAt: null,
  businessName: "Key Pro",
  jobTitle: "Rekey",
  jobNumber: null,
  amountCents: null,
  exportId: null,
  addedJob: null,
  ...over,
});

const sentSetting = (over: Record<string, unknown> = {}) => ({
  category: "job_taken",
  audience: "owner",
  enabled: false,
  locked: false,
  ...over,
});

/** The real client, answered with this body: what an app reads. */
function clientWith(body: unknown) {
  const fetch = vi.fn(async () => new Response(JSON.stringify(body), { status: 200 }));
  const client = createApiClient({
    baseUrl: "https://api.test",
    fetch,
    getAccessToken: async () => "token-1",
    onUnauthorized: () => undefined,
    newId: () => id("c3"),
  });
  return { client, fetch };
}

const readList = (items: unknown[], nextCursor: string | null = null) =>
  clientWith({ items, nextCursor }).client.call(listNotifications, {});

const readSettings = (settings: unknown[]) =>
  clientWith({ settings }).client.call(listNotificationSettings, {
    query: { businessId: BUSINESS },
  });

const refused = { ok: false, error: { code: "internal_error" } };

describe("Client reads a notice kind it does not know (B511)", () => {
  it('Given a list with a known, an unknown and a known kind, when the client reads `listNotifications`, then all three rows come back in order, the unknown one with category `"unknown"` and its other fields kept, and `nextCursor` is kept', async () => {
    const first = sentRow({ id: id("d1") });
    const unknown = sentRow({ id: id("d2"), category: "brand_new", readAt: first.createdAt });
    const last = sentRow({ id: id("d3"), category: "job_stuck" });

    const result = await readList([first, unknown, last], "next-page");

    expect(result).toEqual({
      ok: true,
      value: { items: [first, { ...unknown, category: "unknown" }, last], nextCursor: "next-page" },
    });
  });

  it("Given a row of an unknown kind with a field the app does not know, when the client reads it, then the field is dropped and the row stays", async () => {
    const row = sentRow({ category: "brand_new" });

    const result = await readList([{ ...row, brandNewField: "x" }]);

    expect(result).toEqual({
      ok: true,
      value: { items: [{ ...row, category: "unknown" }], nextCursor: null },
    });
  });

  it("Given a row with no `category`, a `category` that is not text, or an unknown kind with a broken id, when the client reads the list, then it fails with `internal_error`", async () => {
    const { category: _, ...noCategory } = sentRow();
    const broken = [
      noCategory,
      sentRow({ category: 7 }),
      sentRow({ category: "brand_new", id: "broken" }),
    ];

    const whole = await readList([sentRow({ category: "brand_new" })]);
    const results = await Promise.all(broken.map((row) => readList([row])));

    // The same unknown row with a good id reads: only the breakage fails it.
    expect(whole.ok).toBe(true);
    for (const result of results) expect(result).toMatchObject(refused);
  });

  it("Given each known kind, when the client reads a row of it, then the category is unchanged", async () => {
    const items = notificationCategories.map((category) => sentRow({ category }));

    const result = await readList(items);

    expect(result).toEqual({ ok: true, value: { items, nextCursor: null } });
  });

  it('Given an unknown kind, when the client reads `readNotification`\'s answer, then it succeeds with category `"unknown"`', async () => {
    const { client } = clientWith({ notification: sentRow({ category: "brand_new" }) });

    const result = await client.call(readNotification, { params: { notificationId: id("d1") } });

    expect(result).toMatchObject({ ok: true, value: { notification: { category: "unknown" } } });
  });

  it("Given settings with an unknown kind (also with an unknown `audience`), when the client reads `listNotificationSettings`, then every known row comes back unchanged and the unknown one is left out", async () => {
    const known = [
      sentSetting(),
      sentSetting({ category: "job_reminder", audience: "tech", enabled: true }),
    ];

    const result = await readSettings([
      known[0],
      sentSetting({ category: "brand_new" }),
      sentSetting({ category: "newer_still", audience: "brand_new" }),
      known[1],
    ]);

    expect(result).toEqual({ ok: true, value: { settings: known } });
  });

  // B333: an app from before `everyone` leaves the row out before it looks at the audience.
  it("Given a client that does not know the audience of a kind it does not know, when it reads the settings, then the rest come back (guard, B511)", async () => {
    const known = [
      sentSetting(),
      sentSetting({ category: "estimate_declined", audience: "everyone" }),
    ];

    const result = await readSettings([
      sentSetting({ category: "brand_new", audience: "brand_new_audience" }),
      ...known,
    ]);

    expect(result).toEqual({ ok: true, value: { settings: known } });
  });

  it("Given settings with a known kind that has no switch in this app (`export_ready`), when the client reads them, then that row is left out and the rest come back", async () => {
    const known = sentSetting();

    const result = await readSettings([sentSetting({ category: "export_ready" }), known]);

    expect(result).toEqual({ ok: true, value: { settings: [known] } });
  });

  it("Given settings with a broken row of a known kind, when the client reads them, then it fails with `internal_error`", async () => {
    const result = await readSettings([sentSetting({ enabled: "no" })]);

    expect(result).toMatchObject(refused);
  });
});

describe("The API stays strict (B511)", () => {
  it('Given the contract, when `response.schema` of `listNotifications`, `readNotification` and `listNotificationSettings` parses an unknown kind, or the word `"unknown"`, then it fails (guard)', () => {
    const parses = ["brand_new", "unknown"].flatMap((category) => {
      const row = sentRow({ category });
      return [
        listNotifications.response.schema.safeParse({ items: [row], nextCursor: null }),
        readNotification.response.schema.safeParse({ notification: row }),
        listNotificationSettings.response.schema.safeParse({
          settings: [sentSetting({ category })],
        }),
      ];
    });

    expect(parses.map((parsed) => parsed.success)).toEqual(Array(6).fill(false));
  });

  it('Given `setNotificationSetting`, when the path has `"unknown"` or an unknown kind, then it is refused and nothing is sent (guard)', async () => {
    const { client, fetch } = clientWith({ setting: sentSetting() });

    const results = await Promise.all(
      ["unknown", "brand_new"].map((category) =>
        client.call(setNotificationSetting, {
          params: { category: category as "job_taken" },
          body: { businessId: BUSINESS, enabled: false },
        }),
      ),
    );

    for (const result of results) {
      expect(result).toMatchObject({ ok: false, error: { code: "validation_failed" } });
    }
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("Push channels (B511)", () => {
  it("Given the push channels, when they are read, then their ids are exactly `job_offers`, `jobs` and `updates` (guard: an app shows no push on a channel it never made)", () => {
    const ids = Object.keys(pushChannels);

    expect(ids).toEqual(["job_offers", "jobs", "updates"]);
  });
});

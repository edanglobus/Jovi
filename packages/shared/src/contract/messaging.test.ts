// Spec: agent-os/specs/2026-12-14-0900-notifications
import { describe, expect, it } from "vitest";
import {
  apiRoutes,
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
      "evening_summary",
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
      "showBusinessLogo",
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

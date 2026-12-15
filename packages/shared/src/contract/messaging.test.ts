// Spec: agent-os/specs/2026-12-14-0900-notifications
import { describe, expect, it } from "vitest";
import {
  apiRoutes,
  listNotificationSettings,
  listNotifications,
  lockedNotificationCategories,
  notificationAudience,
  notificationCategories,
  readNotification,
  setNotificationSetting,
} from "../index";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";

describe("messaging contract", () => {
  it("given product spec F17, when the categories are read, then tech and owner ones are there and only job_offer is locked", () => {
    expect(notificationCategories).toEqual([
      "job_offer",
      "job_reminder",
      "job_changed",
      "week_closed",
      "job_taken",
      "job_not_taken",
      "job_handed_back",
      "job_closed",
      "job_stuck",
      "evening_summary",
    ]);
    expect(notificationAudience.job_offer).toBe("tech");
    expect(notificationAudience.job_closed).toBe("owner");
    expect(lockedNotificationCategories).toEqual(["job_offer"]);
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

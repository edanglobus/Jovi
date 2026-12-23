// Messaging routes and shapes: the notification center and category settings (F17).
// Spec: agent-os/specs/2026-12-14-0900-notifications, quiet hours: 2026-12-14-2350-quiet-hours
import { z } from "zod";
import { estimateDecisions } from "./estimates";
import { definePage, pageTokenSchema } from "./page";
import { defineRoute, pageOf, pageQuerySchema } from "./route";

/** Product spec F17. Who a category is for; the app shows those of the person's role. */
export const notificationAudience = {
  job_offer: "tech",
  job_reminder: "tech",
  job_changed: "tech",
  week_closed: "tech",
  fix_answered: "tech",
  // B219: the owner canceled a job the tech had an open offer on ("Job no longer available").
  offer_canceled: "tech",
  job_taken: "owner",
  job_not_taken: "owner",
  job_handed_back: "owner",
  fix_requested: "owner",
  job_closed: "owner",
  job_stuck: "owner",
  // B435: a tech added a job for the business.
  job_added: "owner",
  // B451: an invoice email that failed for good.
  invoice_email_failed: "owner",
  evening_summary: "owner",
  // B262: a login from a device the person has not used before. For whoever logged in.
  new_device_login: "everyone",
  // B173: the large Excel export the person queued is saved. Anyone holding export.run may
  // queue one (a manager too), so it is for whoever queued it, like new_device_login.
  export_ready: "everyone",
} as const;

export type NotificationCategory = keyof typeof notificationAudience;

export const notificationCategories = Object.keys(notificationAudience) as [
  NotificationCategory,
  ...NotificationCategory[],
];

/** Always on: a tech can't turn job offers off (F17). */
export const lockedNotificationCategories: readonly NotificationCategory[] = ["job_offer"];

export const notificationCategorySchema = z.enum(notificationCategories);

/** B257 (Edan): these categories have no switch of their own; the named one decides them. */
export const notificationSwitchOf = { offer_canceled: "job_changed" } as const satisfies Partial<
  Record<NotificationCategory, NotificationCategory>
>;

/**
 * No switch at all: always on, never in the settings list. B262: security notices. B173: the
 * export the person asked for.
 */
export const noSwitchNotificationCategories = [
  "new_device_login",
  "export_ready",
] as const satisfies readonly NotificationCategory[];

type NoSwitch = (typeof noSwitchNotificationCategories)[number];

/** A category with its own on/off switch in the settings list. */
export type NotificationSwitch = Exclude<
  NotificationCategory,
  keyof typeof notificationSwitchOf | NoSwitch
>;

export const notificationSwitches = notificationCategories.filter(
  (c): c is NotificationSwitch =>
    !(c in notificationSwitchOf) &&
    !(noSwitchNotificationCategories as readonly string[]).includes(c),
) as [NotificationSwitch, ...NotificationSwitch[]];

export const notificationSwitchSchema = z.enum(notificationSwitches);

export const notificationSchema = z.object({
  id: z.uuid(),
  businessId: z.uuid(),
  category: notificationCategorySchema.describe(
    "What it is about. Newer kinds may be added: show one you don't know as a plain notice",
  ),
  jobId: z.uuid().nullable().describe("The job a tap opens; null when it is not about one job"),
  createdAt: z.iso.datetime(),
  readAt: z.iso.datetime().nullable(),
});
export type Notification = z.infer<typeof notificationSchema>;

/** A notification as the center lists it: with the words its row shows (B141, B218). */
export const listedNotificationSchema = notificationSchema.extend({
  businessName: z.string().describe("The name of the business it came from"),
  jobTitle: z
    .string()
    .nullable()
    .describe("The job's type name; null with no job, or when the caller may not see the job now"),
  jobNumber: z
    .int()
    .nullable()
    .describe("The job's number on a job_closed row the caller sees all jobs of; null otherwise"),
  amountCents: z
    .int()
    .nullable()
    .describe(
      "The closed job's amount on a job_closed row, only for a caller with balance.view_all; null otherwise (B218)",
    ),
  exportId: z.uuid().nullable().describe("The export a tap opens; null when it is not about one"),
  addedJob: z
    .object({
      techName: z.string().nullable().describe("Who added it; null when they have no name now"),
      startsAt: z.iso.datetime().describe("UTC: the scheduled time, or when a now job was added"),
      customerHasOpenJob: z
        .boolean()
        .describe("The customer had another open job when this one was added"),
    })
    .nullable()
    .describe(
      "On a job_added row, only for a caller who may see every job; null otherwise. Never the customer (B435)",
    ),
});
export type ListedNotification = z.infer<typeof listedNotificationSchema>;

// What the apps read (B511): an app older than a kind must still show the rest of the answer.
const isKnownCategory = (category: string): category is NotificationCategory =>
  (notificationCategories as readonly string[]).includes(category);

/** A kind this app does not know becomes `"unknown"`, so no screen can show the raw one. */
const clientCategory = {
  category: z
    .string()
    .transform((c): NotificationCategory | "unknown" => (isKnownCategory(c) ? c : "unknown")),
};
const clientNotificationSchema = notificationSchema.extend(clientCategory);
const clientListedNotificationSchema = listedNotificationSchema.extend(clientCategory);
export type ClientNotification = z.infer<typeof clientNotificationSchema>;
export type ClientListedNotification = z.infer<typeof clientListedNotificationSchema>;

export const notificationSettingSchema = z.object({
  category: notificationSwitchSchema,
  audience: z.enum(["tech", "owner"]),
  enabled: z.boolean(),
  locked: z.boolean().describe("true: always on, the switch can't change it"),
});
export type NotificationSetting = z.infer<typeof notificationSettingSchema>;

/** True for a row of a kind with no switch in this app. A row with no kind at all is broken. */
function isUnknownSwitch(row: unknown): boolean {
  const category = (row as { category?: unknown } | null)?.category;
  return typeof category === "string" && !notificationSwitchSchema.safeParse(category).success;
}

/** The apps leave those rows out (B511): they have no words for the switch. */
const clientSettingsSchema = z.preprocess(
  (rows) => (Array.isArray(rows) ? rows.filter((row) => !isUnknownSwitch(row)) : rows),
  z.array(notificationSettingSchema),
);

const notFound = {
  status: 404,
  code: "not_found",
  when: "The caller is not in the business",
} as const;

export const listNotifications = defineRoute({
  id: "listNotifications",
  method: "get",
  path: "/v1/notifications",
  tag: "messaging",
  summary: "Your notification center, newest first, across your businesses or filtered to one",
  access: "signed_in",
  noBusinessCheck:
    "Reads the caller's own notifications across all their businesses; a filter is checked",
  query: pageQuerySchema.extend({ businessId: z.uuid().optional() }),
  response: {
    status: 200,
    schema: pageOf(listedNotificationSchema),
    reads: pageOf(clientListedNotificationSchema),
  },
  errors: [
    { status: 400, code: "validation_failed", when: "A field is wrong, or the cursor is broken" },
    notFound,
  ],
});

export const readNotification = defineRoute({
  id: "readNotification",
  method: "post",
  path: "/v1/notifications/{notificationId}/read",
  tag: "messaging",
  summary: "Mark one of your notifications read; a second call keeps the first time",
  access: "signed_in",
  noBusinessCheck: "A notification is its person's own: the database finds it by the caller",
  params: z.object({ notificationId: z.uuid() }),
  response: {
    status: 200,
    schema: z.object({ notification: notificationSchema }),
    reads: z.object({ notification: clientNotificationSchema }),
  },
  errors: [{ status: 404, code: "not_found", when: "Not one of your notifications" }],
});

export const listNotificationSettings = defineRoute({
  id: "listNotificationSettings",
  method: "get",
  path: "/v1/notification-settings",
  tag: "messaging",
  summary: "Your notification categories in one business, each on or off",
  access: "signed_in",
  query: z.object({ businessId: z.uuid() }),
  response: {
    status: 200,
    schema: z.object({ settings: z.array(notificationSettingSchema) }),
    reads: z.object({ settings: clientSettingsSchema }),
  },
  errors: [notFound],
});

export const setNotificationSetting = defineRoute({
  id: "setNotificationSetting",
  method: "put",
  path: "/v1/notification-settings/{category}",
  tag: "messaging",
  summary: "Turn one notification category on or off in one business. Off stops it at once",
  access: "signed_in",
  params: z.object({ category: notificationSwitchSchema }),
  body: z.object({ businessId: z.uuid(), enabled: z.boolean() }),
  response: { status: 200, schema: z.object({ setting: notificationSettingSchema }) },
  errors: [notFound, { status: 409, code: "category_locked", when: "Job offers are always on" }],
});

/** "HH:MM", 24 hours, in the business time zone. */
const clockTime = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM, 24 hours")
  .describe("HH:MM, 24 hours, in the business time zone");

/** F17 quiet hours: only urgent notifications push. end before start = the window crosses midnight. */
export const quietHoursSchema = z
  .object({ start: clockTime, end: clockTime })
  .refine((q) => q.start !== q.end, { path: ["end"], message: "End must differ from start" });
export type QuietHours = z.infer<typeof quietHoursSchema>;

const quietHoursAnswer = z.object({
  quietHours: quietHoursSchema.nullable().describe("null = no quiet hours"),
});

export const getQuietHours = defineRoute({
  id: "getQuietHours",
  method: "get",
  path: "/v1/quiet-hours",
  tag: "messaging",
  summary: "Your quiet hours in one business: only urgent notifications push then",
  access: "signed_in",
  query: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: quietHoursAnswer },
  errors: [{ status: 400, code: "validation_failed", when: "businessId is not a UUID" }, notFound],
});

export const setQuietHours = defineRoute({
  id: "setQuietHours",
  method: "put",
  path: "/v1/quiet-hours",
  tag: "messaging",
  summary: "Set or clear (null) your quiet hours in one business. Applies to the next notification",
  access: "signed_in",
  body: z.object({ businessId: z.uuid(), quietHours: quietHoursSchema.nullable() }),
  response: { status: 200, schema: quietHoursAnswer },
  errors: [
    { status: 400, code: "validation_failed", when: "A time is not HH:MM, or end equals start" },
    notFound,
  ],
});

// Real push (B73). Spec: agent-os/specs/2026-12-22-1500-real-push
/**
 * Android notification channels. The phone creates them (same ids); the API names one per push.
 * Job offers get their own loud channel, so a person can quiet the rest and keep offers.
 * A new kind uses one of these three: Android shows no push on a channel the app never made (B511).
 */
export const pushChannels = {
  job_offers: { name: "Job offers", importance: "max" },
  jobs: { name: "Job updates", importance: "high" },
  updates: { name: "Summaries and account", importance: "default" },
} as const;
export type PushChannel = keyof typeof pushChannels;

/** Which channel each category goes to. */
export const pushChannelOf = {
  job_offer: "job_offers",
  job_reminder: "jobs",
  job_changed: "jobs",
  offer_canceled: "jobs",
  fix_answered: "jobs",
  job_taken: "jobs",
  job_not_taken: "jobs",
  job_handed_back: "jobs",
  fix_requested: "jobs",
  job_closed: "jobs",
  job_stuck: "jobs",
  job_added: "jobs",
  invoice_email_failed: "jobs",
  week_closed: "updates",
  evening_summary: "updates",
  new_device_login: "updates",
  export_ready: "updates",
} as const satisfies Record<NotificationCategory, PushChannel>;

/** B361: only a job offer push has buttons. Expo's category id: no ":" or "-" in it. */
export const offerPushCategory = "job_offer" satisfies NotificationCategory;
/** The offer push's buttons, by the ids a press comes back with. */
export const offerPushActions = { accept: "accept", decline: "decline" } as const;
export type OfferPushAction = (typeof offerPushActions)[keyof typeof offerPushActions];

/** An Expo push token as the phone gets it. Never logged. */
export const pushTokenSchema = z
  .string()
  .regex(/^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$/, "Must be an Expo push token");

export const registerPushToken = defineRoute({
  id: "registerPushToken",
  method: "post",
  path: "/v1/push-tokens",
  tag: "messaging",
  summary:
    "Save this phone's push token for the caller, so their pushes reach it. Sending it again only refreshes it; a token another person saved moves to the caller (one phone, one person). A person keeps at most 10; the oldest goes",
  access: "signed_in",
  noBusinessCheck: "A push token is the caller's own, for all their businesses",
  body: z.object({ token: pushTokenSchema }),
  response: { status: 204 },
  errors: [{ status: 400, code: "validation_failed", when: "token is not an Expo push token" }],
});

export const removePushToken = defineRoute({
  id: "removePushToken",
  method: "post",
  path: "/v1/push-tokens/remove",
  tag: "messaging",
  summary:
    "Stop pushes to this phone for the caller (log out). A token that is not the caller's, or is gone already, changes nothing and answers the same",
  access: "signed_in",
  noBusinessCheck: "A push token is the caller's own, for all their businesses",
  body: z.object({ token: pushTokenSchema }),
  response: { status: 204 },
  errors: [{ status: 400, code: "validation_failed", when: "token is not an Expo push token" }],
});

export const messagingRoutes = [
  listNotifications,
  readNotification,
  listNotificationSettings,
  setNotificationSetting,
  getQuietHours,
  setQuietHours,
  registerPushToken,
  removePushToken,
] as const;

// Email unsubscribe pages (B125, ADR 0020 point 4, CAN-SPAM). No login: the token is the proof.
// Spec: agent-os/specs/2026-12-15-1950-email-unsubscribe
const unsubscribeParams = z.object({ token: pageTokenSchema });

export const showUnsubscribe = definePage({
  id: "showUnsubscribe",
  method: "get",
  path: "/email/unsubscribe/{token}",
  tag: "messaging",
  summary:
    "The footer link: a page with the business name and one Unsubscribe button. Changes nothing (mail scanners open links)",
  params: unsubscribeParams,
});

export const confirmUnsubscribe = definePage({
  id: "confirmUnsubscribe",
  method: "post",
  path: "/email/unsubscribe/{token}",
  tag: "messaging",
  summary:
    "The button, and the mail app's one-click unsubscribe (List-Unsubscribe-Post): adds the address to the business's suppression list",
  params: unsubscribeParams,
});

// The receipt page (B126, product spec F6 "Receipt is a web page with a unique link", ADR 0020).
// No login: the sealed token names the business and the job. Read only.
// Spec: agent-os/specs/2026-12-19-0135-receipt-email
export const showReceipt = definePage({
  id: "showReceipt",
  method: "get",
  path: "/r/{token}",
  tag: "messaging",
  summary:
    "The receipt link in the receipt email: the done job's receipt in the business's name. Changes nothing; 7 days after the close it shows only how to reach the business",
  params: z.object({ token: pageTokenSchema }),
});

// The estimate page (B333): no login, the sealed token names one sent version. A GET changes
// nothing (mail scanners open links); only the POST decides.
// Spec: agent-os/specs/2026-12-23-1332-estimate-approve-page
const estimatePageParams = z.object({ token: pageTokenSchema });

/** The form the page's two buttons post (application/x-www-form-urlencoded). */
export const estimateAnswerFormSchema = z.object({ decision: z.enum(estimateDecisions) });

export const showEstimate = definePage({
  id: "showEstimate",
  method: "get",
  path: "/e/{token}",
  tag: "messaging",
  summary:
    "The link in the estimate email: the sent version in the business's name, with Approve and Decline while it can be decided. Changes nothing; expired, replaced or closed shows only how to reach the business",
  params: estimatePageParams,
});

export const answerEstimate = definePage({
  id: "answerEstimate",
  method: "post",
  path: "/e/{token}",
  tag: "messaging",
  summary:
    "The page's Approve or Decline: decides that version once. The same answer again shows the first; the other one is refused",
  params: estimatePageParams,
});

export const messagingPages = [showUnsubscribe, confirmUnsubscribe, showReceipt] as const;

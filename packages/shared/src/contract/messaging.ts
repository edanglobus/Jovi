// Messaging routes and shapes: the notification center and category settings (F17).
// Spec: agent-os/specs/2026-12-14-0900-notifications, quiet hours: 2026-12-14-2350-quiet-hours
import { z } from "zod";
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
  // B532: an estimate email that failed for good.
  estimate_email_failed: "owner",
  evening_summary: "owner",
  // B333: the customer answered an estimate. For who sees every job, and the job's tech.
  estimate_approved: "everyone",
  estimate_declined: "everyone",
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

/** What a job_changed notice is about, for its reader (B993): given to them, gone to someone else, canceled, or edited. */
export const jobChangeSchema = z.enum(["assigned", "moved", "canceled", "changed"]);
export type JobChange = z.infer<typeof jobChangeSchema>;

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
      "The closed job's amount before tax on a job_closed row, only for a caller with balance.view_all; null otherwise (B218)",
    ),
  taxCents: z
    .int()
    .min(0)
    .nullable()
    .optional()
    .describe("The tax on top of amountCents, null when that is; left out by an API before B721"),
  job: z
    .object({
      area: z.string().nullable().describe("The town, else the postal code. Never the street"),
      scheduledAt: z.iso.datetime().nullable().describe("UTC; null for a job for right away"),
      urgent: z.boolean(),
      techFirstName: z
        .string()
        .nullable()
        .describe(
          "Whom it is about (who took the job, handed it back, added it, or whose job it is), only for a caller who may see every job",
        ),
    })
    .nullable()
    .optional()
    .describe(
      "About the job, for the row's words; null as jobTitle is. Left out by an API before B886. Never the customer",
    ),
  jobChange: jobChangeSchema
    .nullable()
    .optional()
    .describe(
      "On a job_changed row: what happened to the job for the caller; null on older rows and other categories; left out by an API before B993",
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
  audience: z.enum(["tech", "owner", "everyone"]),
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
  estimate_email_failed: "jobs",
  estimate_approved: "jobs",
  estimate_declined: "jobs",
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
    "Save this phone's push token for the caller, so their pushes reach it. Sending it again only refreshes it; a token another person saved moves to the caller (one phone, one person). A person keeps at most 10; the oldest goes. Pushes stop when the session that saved it ends",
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

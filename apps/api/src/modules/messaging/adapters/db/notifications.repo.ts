// Postgres side of NotificationsRepo: messaging.* functions (migrations 20261214090000,
// 20261215010000 quiet hours, 20261219030000 offer push words).
import {
  jobChangeSchema,
  type ListedNotification,
  type Notification,
  notificationCategorySchema,
} from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime } from "../../../../platform/db";
import type {
  ListedRow,
  NoticeFacts,
  NotificationsRepo,
  NotifiedOffers,
  QuietHoursOutcome,
  SavedNotification,
} from "../../application/ports";

const notificationFields = z.object({
  id: z.uuid(),
  business_id: z.uuid(),
  user_id: z.uuid(),
  category: notificationCategorySchema,
  job_id: z.uuid().nullable(),
  created_at: z.string(),
  read_at: z.string().nullable(),
});

const toNotification = (n: z.infer<typeof notificationFields>): Notification => ({
  id: n.id,
  businessId: n.business_id,
  category: n.category,
  jobId: n.job_id,
  createdAt: utcTime.parse(n.created_at),
  readAt: n.read_at === null ? null : utcTime.parse(n.read_at),
});

/** A row a sender just wrote, with whether to push it now (B75 quiet hours). Also used by B294. */
export const sentRow = notificationFields.extend({ push: z.boolean() }).transform(
  (n): SavedNotification => ({
    userId: n.user_id,
    notification: toNotification(n),
    at: n.created_at,
    push: n.push,
  }),
);

// B886 (20270102003000): null when the reader may not see the job now.
const jobFacts = z
  .object({
    job_type: z.string(),
    area: z.string().nullable(),
    scheduled_at: utcTime.nullable(),
    urgent: z.boolean(),
    tech_first_name: z.string().nullable(),
  })
  .transform((job) => ({
    jobType: job.job_type,
    area: job.area,
    scheduledAt: job.scheduled_at,
    urgent: job.urgent,
    techFirstName: job.tech_first_name,
  }));

/** null: not this person's notice. */
const factsAnswer = z
  .object({
    facts: jobFacts.nullable(),
    job_change: jobChangeSchema.nullish(),
    time_zone: z.string(),
  })
  .nullable()
  .transform(
    (answer): NoticeFacts => ({
      job: answer?.facts ? { ...answer.facts, timeZone: answer.time_zone } : null,
      change: answer?.job_change ?? null,
    }),
  );

const notificationRow = notificationFields.transform(toNotification);

/**
 * A row of a kind a newer version wrote, seen by an API that was rolled back (B527). Only its place
 * in the list is read.
 */
const unknownKindRow = z
  .object({
    id: z.uuid(),
    category: z.string().refine((c) => !notificationCategorySchema.safeParse(c).success),
    created_at: z.string(),
  })
  .transform((n): ListedRow => ({ id: n.id, at: n.created_at, notification: null }));

/** A page row: the saved row plus the words the center shows (20261214235500, 20261218160218). */
const listedRow = notificationFields
  .extend({
    business_name: z.string(),
    job_title: z.string().nullable(),
    job_number: z.int().nullable(),
    amount_cents: z.int().nullable(),
    // Left out by a database from before B721.
    tax_cents: z.int().nullish(),
    // Left out by a database from before B886.
    job: jobFacts.nullish(),
    // Left out by a database from before B993.
    job_change: jobChangeSchema.nullish(),
    // B173: set on export_ready rows (20261220204100).
    export_id: z.uuid().nullish(),
    // B435: set on job_added rows, null when the reader may not see every job (20261223213300).
    added_job: z
      .object({
        tech_name: z.string().nullable(),
        starts_at: utcTime,
        customer_has_open_job: z.boolean(),
      })
      .nullish(),
  })
  .transform(
    (n): ListedRow => ({
      id: n.id,
      at: n.created_at,
      notification: {
        ...toNotification(n),
        businessName: n.business_name,
        jobTitle: n.job_title,
        jobNumber: n.job_number,
        amountCents: n.amount_cents,
        taxCents: n.tax_cents,
        job: n.job && {
          area: n.job.area,
          scheduledAt: n.job.scheduledAt,
          urgent: n.job.urgent,
          techFirstName: n.job.techFirstName,
        },
        jobChange: n.job_change ?? null,
        exportId: n.export_id ?? null,
        addedJob: n.added_job
          ? {
              techName: n.added_job.tech_name,
              startsAt: n.added_job.starts_at,
              customerHasOpenJob: n.added_job.customer_has_open_job,
            }
          : null,
      } satisfies ListedNotification,
    }),
  );

const notifyAnswer = z
  .object({
    outcome: z.literal("ok"),
    notifications: z.array(sentRow),
    words: z
      .object({ job_type: z.string(), area: z.string().nullable(), urgent: z.boolean() })
      .nullable(),
  })
  .transform(
    ({ notifications, words }): NotifiedOffers => ({
      notifications,
      words: words && { jobType: words.job_type, area: words.area, urgent: words.urgent },
    }),
  );

const pageAnswer = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("ok"),
    notifications: z.array(z.union([unknownKindRow, listedRow])),
  }),
  z.object({ outcome: z.literal("not_found") }),
]);

const readAnswer = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("ok"),
    notification: z.union([unknownKindRow.transform(() => null), notificationRow]),
  }),
  z.object({ outcome: z.literal("not_found") }),
]);

const settingsAnswer = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("ok"),
    settings: z.array(z.object({ category: z.string(), enabled: z.boolean() })),
  }),
  z.object({ outcome: z.literal("not_found") }),
]);

const quietHoursAnswer = z
  .discriminatedUnion("outcome", [
    z.object({
      outcome: z.literal("ok"),
      quiet_hours: z.object({ start: z.string(), end: z.string() }).nullable(),
    }),
    z.object({ outcome: z.literal("not_found") }),
  ])
  .transform(
    (a): QuietHoursOutcome =>
      a.outcome === "ok" ? { outcome: "ok", quietHours: a.quiet_hours } : a,
  );

const setAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("ok"), enabled: z.boolean() }),
  z.object({ outcome: z.enum(["locked", "not_found"]) }),
]);

export function createNotificationsRepo(db: Db): NotificationsRepo {
  /** One messaging function as the caller, its jsonb answer parsed. */
  const call = <T>(userId: string, sql: string, params: unknown[], schema: z.ZodType<T>) =>
    db.asCaller(userId, async (query) => {
      const [row] = await query<{ answer: unknown }>(sql, params);
      return schema.parse(row?.answer);
    });

  return {
    notifyOffers: (userId, businessId, jobId) =>
      call(
        userId,
        "select messaging.notify_offers($1, $2) as answer",
        [businessId, jobId],
        notifyAnswer,
      ),
    jobFacts: (userId, notificationId) =>
      call(userId, "select messaging.notice_facts($1) as answer", [notificationId], factsAnswer),
    page: (userId, request) =>
      call(
        userId,
        "select messaging.notifications_page($1, $2, $3, $4) as answer",
        [request.businessId, request.before?.at ?? null, request.before?.id ?? null, request.rows],
        pageAnswer,
      ),
    markRead: async (userId, notificationId) => {
      const read = await call(
        userId,
        "select messaging.mark_read($1) as answer",
        [notificationId],
        readAnswer,
      );
      return read.outcome === "ok" ? read.notification : null;
    },
    settings: async (userId, businessId) => {
      const found = await call(
        userId,
        "select messaging.settings_of($1) as answer",
        [businessId],
        settingsAnswer,
      );
      return found.outcome === "ok" ? found.settings : null;
    },
    setSetting: (userId, businessId, category, enabled) =>
      call(
        userId,
        "select messaging.set_setting($1, $2, $3) as answer",
        [businessId, category, enabled],
        setAnswer,
      ),
    quietHours: (userId, businessId) =>
      call(userId, "select messaging.quiet_hours_of($1) as answer", [businessId], quietHoursAnswer),
    setQuietHours: (userId, businessId, quietHours) =>
      call(
        userId,
        "select messaging.set_quiet_hours($1, $2::time, $3::time) as answer",
        [businessId, quietHours?.start ?? null, quietHours?.end ?? null],
        quietHoursAnswer,
      ),
  };
}

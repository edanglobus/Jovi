// Postgres side of CalendarRepo: jobs.calendar (newest: migration 20270102000000).
import { type Calendar, type CalendarJob, jobNumberSchema, jobStatuses } from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime as utc } from "../../../../platform/db";
import type { CalendarRepo } from "../../application/ports";

// Only the fields the calendar needs; anything else in the row is dropped.
const calendarRow = z
  .object({
    id: z.uuid(),
    number: jobNumberSchema,
    status: z.enum(jobStatuses),
    urgent: z.boolean(),
    tech_id: z.uuid().nullable(),
    job_type: z.object({ name: z.string(), icon: z.string() }),
    address: z.string(),
    start: utc,
    planned_start: utc.nullish(),
    minutes: z.int().min(1),
    quoted_price_cents: z.int().min(0).nullable(),
    offered_to: z.int().min(0),
    customer_name: z.string().nullable(),
    late_since: utc.nullable(),
    tech_phone: z.string().nullable(),
  })
  .transform(
    (r): CalendarJob => ({
      id: r.id,
      number: r.number,
      status: r.status,
      urgent: r.urgent,
      techId: r.tech_id,
      jobType: r.job_type,
      address: r.address,
      start: r.start,
      ...(r.planned_start && { plannedStart: r.planned_start }),
      minutes: r.minutes,
      quotedPriceCents: r.quoted_price_cents,
      offeredTo: r.offered_to,
      customerName: r.customer_name,
      lateSince: r.late_since,
      techPhone: r.tech_phone,
    }),
  );

const calendarAnswer = z
  .object({
    time_zone: z.string(),
    from: z.iso.date(),
    days: z.int(),
    techs: z.array(z.object({ id: z.uuid(), name: z.string() })),
    jobs: z.array(calendarRow),
  })
  .transform(
    (c): Calendar => ({
      timeZone: c.time_zone,
      from: c.from,
      days: c.days,
      techs: c.techs,
      jobs: c.jobs,
    }),
  );

export function createCalendarRepo(db: Db): CalendarRepo {
  return {
    read: (userId, businessId, from, days, includeCanceled) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select jobs.calendar($1, $2, $3, $4) as answer",
          [businessId, from, days, includeCanceled],
        );
        return calendarAnswer.parse(row?.answer);
      }),
  };
}

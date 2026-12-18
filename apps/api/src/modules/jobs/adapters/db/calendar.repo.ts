// Postgres side of CalendarRepo: jobs.calendar (migrations 20261214203000, 20261219080000).
import { type Calendar, type CalendarJob, jobStatuses } from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime as utc } from "../../../../platform/db";
import type { CalendarRepo } from "../../application/ports";

// Only the fields the calendar needs; anything else in the row is dropped.
const calendarRow = z
  .object({
    id: z.uuid(),
    status: z.enum(jobStatuses),
    urgent: z.boolean(),
    tech_id: z.uuid().nullable(),
    job_type: z.object({ name: z.string(), icon: z.string() }),
    address: z.string(),
    start: utc,
    minutes: z.int().min(1),
    quoted_price_cents: z.int().min(0).nullable(),
    offered_to: z.int().min(0),
  })
  .transform(
    (r): CalendarJob => ({
      id: r.id,
      status: r.status,
      urgent: r.urgent,
      techId: r.tech_id,
      jobType: r.job_type,
      address: r.address,
      start: r.start,
      minutes: r.minutes,
      quotedPriceCents: r.quoted_price_cents,
      offeredTo: r.offered_to,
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
    read: (userId, businessId, from, days) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select jobs.calendar($1, $2, $3) as answer",
          [businessId, from, days],
        );
        return calendarAnswer.parse(row?.answer);
      }),
  };
}

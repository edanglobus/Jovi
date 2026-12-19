// Postgres side of MyScheduleRepo: jobs.my_schedule (migration 20261215002500).
import { activeJobStatuses, type MySchedule, type ScheduleJob } from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime as utc } from "../../../../platform/db";
import type { MyScheduleRepo } from "../../application/ports";

// Only the fields the agenda needs; anything else in the row is dropped.
const scheduleRow = z
  .object({
    id: z.uuid(),
    business_id: z.uuid(),
    status: z.enum(activeJobStatuses),
    urgent: z.boolean(),
    job_type: z.object({ name: z.string(), icon: z.string() }),
    address: z.string(),
    start: utc,
    scheduled_at: utc.nullable(),
    minutes: z.int().min(1),
    day: z.iso.date(),
  })
  .transform(
    (r): ScheduleJob => ({
      id: r.id,
      businessId: r.business_id,
      status: r.status,
      urgent: r.urgent,
      jobType: { name: r.job_type.name, icon: r.job_type.icon },
      address: r.address,
      start: r.start,
      scheduledAt: r.scheduled_at,
      minutes: r.minutes,
      day: r.day,
    }),
  );

const scheduleAnswer = z
  .object({
    businesses: z.array(
      z.object({ id: z.uuid(), name: z.string(), time_zone: z.string(), today: z.iso.date() }),
    ),
    jobs: z.array(scheduleRow),
  })
  .transform(
    (s): MySchedule => ({
      businesses: s.businesses.map((b) => ({
        id: b.id,
        name: b.name,
        timeZone: b.time_zone,
        today: b.today,
      })),
      jobs: s.jobs,
    }),
  );

export function createMyScheduleRepo(db: Db): MyScheduleRepo {
  return {
    read: (userId, from, days) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select jobs.my_schedule($1, $2) as answer",
          [from ?? null, days],
        );
        return scheduleAnswer.parse(row?.answer);
      }),
  };
}

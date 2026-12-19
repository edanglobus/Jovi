// Postgres side of BoardRepo: jobs.board (migration 20261214172000, number 20261215062200,
// tech id 20261215084000, customer name 20261215160000).
import { type Board, type BoardJob, jobNumberSchema, jobStatuses } from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime as utc } from "../../../../platform/db";
import type { BoardRepo } from "../../application/ports";

const boardRow = z
  .object({
    id: z.uuid(),
    number: jobNumberSchema,
    customer_name: z.string().nullable(),
    status: z.enum(jobStatuses),
    urgent: z.boolean(),
    scheduled_at: utc.nullable(),
    job_type: z.object({ name: z.string(), icon: z.string() }),
    tech_id: z.uuid().nullable(),
    tech_name: z.string().nullable(),
    since: utc,
    offered_to: z.int(),
    amount_cents: z.int().nullable(),
  })
  .transform(
    (r): BoardJob => ({
      id: r.id,
      number: r.number,
      customerName: r.customer_name,
      status: r.status,
      urgent: r.urgent,
      scheduledAt: r.scheduled_at,
      jobType: r.job_type,
      techId: r.tech_id,
      techName: r.tech_name,
      since: r.since,
      offeredTo: r.offered_to,
      amountCents: r.amount_cents,
    }),
  );

const boardAnswer = z
  .object({
    time_zone: z.string(),
    day: z.iso.date(),
    open_now: z.array(boardRow),
    today: z.array(boardRow),
    closed: z.array(boardRow),
    revenue_cents: z.int(),
  })
  .transform(
    (b): Board => ({
      timeZone: b.time_zone,
      day: b.day,
      openNow: b.open_now,
      today: b.today,
      closed: b.closed,
      revenueCents: b.revenue_cents,
    }),
  );

export function createBoardRepo(db: Db): BoardRepo {
  return {
    read: (userId, businessId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>("select jobs.board($1) as answer", [
          businessId,
        ]);
        return boardAnswer.parse(row?.answer);
      }),
  };
}

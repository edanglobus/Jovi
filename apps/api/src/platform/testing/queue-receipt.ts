import type postgres from "postgres";

/**
 * Writes the event a done job's receipt goes out by, without its delivery, as messaging.ask_receipt does
 * when the owner sends it (B717). For tests of the listener; the real route is in send-receipt.routes.db.test.ts.
 */
export const queueReceipt = (admin: postgres.Sql, jobId: string) => admin`
  insert into platform.outbox (business_id, name, payload, occurred_at)
  select business_id, 'JobDone', jsonb_build_object('jobId', job_id, 'eventId', id), now()
    from jobs.job_events where job_id = ${jobId} and to_status = 'done'`;

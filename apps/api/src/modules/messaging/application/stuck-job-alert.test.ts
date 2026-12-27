// B201 acceptance "Stuck job alert handler" (API side): the queue worker runs a
// 'messaging.stuck_job_alert' item through the handler messaging exports (messagingQueueHandlers),
// which calls messaging.alert_stuck_job with no caller. The database is a fake that answers
// platform.claim_queue with the item and messaging.alert_stuck_job like the real one
// (supabase/tests/scheduled_sends_queue.sql).
// Spec: agent-os/specs/2026-12-19-0430-scheduled-sends-queue
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../platform/db";
import type { LogFields, Logger } from "../../../platform/logger";
import { createFakeErrorReporter } from "../../../platform/monitoring";
import { outsideTransaction } from "../../../platform/outside-transaction";
import { createQueueWorker } from "../../../platform/queue";
import { createTestEmailCap, createTestUses } from "../../../platform/testing";
import { createMessagingModule, messagingQueueHandlers } from "../index";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const QUEUE_ITEM = "0193b6a0-7c00-7000-8000-0000000000f2";
const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const MIA = "0193b6a0-7c00-7000-8000-0000000000a3";

/** A 'messaging.stuck_job_alert' row as platform.claim_queue answers it (no requester). */
const stuckItem = () => ({
  id: QUEUE_ITEM,
  business_id: BUSINESS,
  kind: "messaging.stuck_job_alert",
  payload: { jobId: JOB },
  tries: 1,
  state: "waiting",
  requested_by: null,
  run_at: "2026-12-18T07:35:00.000Z",
});

/** What messaging.alert_stuck_job answers. */
const alerted = (notifications: number) => ({ outcome: "ok", notifications });
const notStuck = { outcome: "skipped", reason: "not_stuck" };

interface LogLine {
  level: string;
  message: string;
  fields: LogFields;
}

/** Keeps every line with the fields of its child loggers, so a test reads what would be written. */
function recordingLogger(lines: LogLine[], bound: LogFields = {}): Logger {
  const line =
    (level: string) =>
    (message: string, fields: LogFields = {}) => {
      lines.push({ level, message, fields: { ...bound, ...fields } });
    };
  return {
    debug: line("debug"),
    info: line("info"),
    warn: line("warn"),
    error: line("error"),
    fatal: line("fatal"),
    child: (fields) => recordingLogger(lines, { ...bound, ...fields }),
  };
}

function setup({
  answer = alerted(2) as Record<string, unknown>,
  dbFails = false,
}: {
  answer?: Record<string, unknown>;
  dbFails?: boolean;
} = {}) {
  let due: unknown[] = [];
  const db = createFakeDb((text) => {
    if (text.includes("claim_queue")) return due.splice(0, 1);
    if (text.includes("queue_failed")) return [{ state: "waiting" }];
    if (text.includes("queue_done")) return [];
    if (text.includes("alert_stuck_job")) {
      if (dbFails) throw new Error("db down");
      return [{ answer }];
    }
    return [];
  });
  const lines: LogLine[] = [];
  const reporter = createFakeErrorReporter();
  const messaging = createMessagingModule({
    emailCap: createTestEmailCap(),
    uses: createTestUses(),
    db,
    push: { send: async () => undefined },
    logger: recordingLogger(lines),
    errorReporter: reporter,
    emailLinks: { secret: "test-email-link-secret-0123456789abcdef", publicApiUrl: "https://x" },
    pushReceipts: { read: async () => new Map() },
    email: outsideTransaction("email", {
      send: async () => ({ providerMessageId: "fake-1" }),
    }),
  } as Parameters<typeof createMessagingModule>[0]);
  const worker = createQueueWorker({
    db,
    handlers: messagingQueueHandlers(messaging),
    logger: recordingLogger([]),
    errorReporter: reporter,
  });
  const runItem = async () => {
    due = [stuckItem()];
    await worker.runDue();
  };
  const marked = (step: "queue_done" | "queue_failed") =>
    db.calls.filter((call) => call.text.includes(step));
  const alertCalls = () => db.calls.filter((call) => call.text.includes("alert_stuck_job"));
  return { runItem, marked, alertCalls, lines, reporter };
}

describe("stuck job alert handler", () => {
  it("Given a 'messaging.stuck_job_alert' item, when the worker runs it, then messaging.alert_stuck_job is called with the item's business and jobId and the item is done", async () => {
    const { runItem, marked, alertCalls } = setup();

    await runItem();

    expect(alertCalls().map((call) => call.params)).toEqual([[BUSINESS, JOB]]);
    expect(alertCalls().map((call) => call.userId)).toEqual(["system"]);
    expect(marked("queue_done").map((call) => call.params[0])).toEqual([QUEUE_ITEM]);
    expect(marked("queue_failed")).toHaveLength(0);
  });

  it("Given the database fails, when the worker runs the item, then the handler throws so the queue retries", async () => {
    const { runItem, marked, alertCalls } = setup({ dbFails: true });

    await runItem();

    expect(alertCalls()).toHaveLength(1);
    expect(marked("queue_failed").map((call) => call.params[0])).toEqual([QUEUE_ITEM]);
    expect(marked("queue_done")).toHaveLength(0);
  });

  it.each([
    ["ok", alerted(2), 2],
    ["not_stuck", notStuck, 0],
  ] as const)(
    "Given any alert or skip (%s), when the log lines are read, then they have jobId, the outcome and the count, and never a name or a person's id",
    async (_case, answer, count) => {
      const { runItem, lines, reporter } = setup({ answer: answer as Record<string, unknown> });

      await runItem();

      const own = lines.filter((line) => line.fields.jobId === JOB);
      expect(
        own.some(
          (line) =>
            line.fields.outcome === answer.outcome &&
            (line.fields.count ?? line.fields.notifications) === count,
        ),
        JSON.stringify(lines),
      ).toBe(true);
      const written = JSON.stringify([lines, reporter.captured]);
      for (const secret of [OLIVE, MIA, "Olive", "Mia", "userId", "user_id"]) {
        expect(written, secret).not.toContain(secret);
      }
    },
  );
});

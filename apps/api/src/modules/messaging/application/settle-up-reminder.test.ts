// B809 acceptance "Handler (API)": the queue worker runs a 'messaging.settle_up_reminder' item through the
// handler messaging exports. The database is a fake that answers like supabase/tests/settle_up_reminder.sql.
// Spec: agent-os/specs/2026-12-26-2340-settle-up-day-reminder
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../platform/db";
import type { LogFields, Logger } from "../../../platform/logger";
import { createFakeErrorReporter } from "../../../platform/monitoring";
import { outsideTransaction } from "../../../platform/outside-transaction";
import { createQueueWorker } from "../../../platform/queue";
import { createTestEmailCap, createTestUses } from "../../../platform/testing";
import { createMessagingModule, messagingQueueHandlers } from "../index";
import type { PushPort } from "./ports";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const QUEUE_ITEM = "0193b6a0-7c00-7000-8000-0000000000f3";
const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const MIA = "0193b6a0-7c00-7000-8000-0000000000a3";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a5";
const OLIVE_ROW = "0193b6a0-7c00-7000-8000-0000000000e1";
const MIA_ROW = "0193b6a0-7c00-7000-8000-0000000000e2";
const DAY = "2026-12-20";

/** A 'messaging.settle_up_reminder' row as platform.claim_queue answers it (no requester). */
const reminderItem = (payload: unknown = { day: DAY }) => ({
  id: QUEUE_ITEM,
  business_id: BUSINESS,
  kind: "messaging.settle_up_reminder",
  payload,
  tries: 1,
  state: "waiting",
  requested_by: null,
  run_at: "2026-12-21T00:00:00.000Z",
});

/** A center row as messaging.sent_answer writes it. */
const sentRow = (id: string, userId: string, push: boolean) => ({
  id,
  business_id: BUSINESS,
  user_id: userId,
  category: "settle_up_day",
  job_id: null,
  created_at: "2026-12-21T00:00:01.123456+00:00",
  read_at: null,
  push,
});

/** Olive pushes now, Mia is in quiet hours. Olive's own old balance is in the answer too. */
const sent = {
  outcome: "ok",
  businessName: "Lock Pros",
  balances: [
    { tech_id: DANI, tech_name: "Dani", balance_cents: -31000 },
    { tech_id: OLIVE, tech_name: "Olive", balance_cents: -9900 },
  ],
  notifications: [sentRow(OLIVE_ROW, OLIVE, true), sentRow(MIA_ROW, MIA, false)],
};
const skipped = (reason: string) => ({ outcome: "skipped", reason });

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
  answer = sent as Record<string, unknown>,
  dbFails = false,
  pushFails = false,
  payload = { day: DAY } as unknown,
}: {
  answer?: Record<string, unknown>;
  dbFails?: boolean;
  pushFails?: boolean;
  payload?: unknown;
} = {}) {
  let due: unknown[] = [];
  const db = createFakeDb((text) => {
    if (text.includes("claim_queue")) return due.splice(0, 1);
    if (text.includes("queue_failed")) return [{ state: "waiting" }];
    if (text.includes("queue_done")) return [];
    if (text.includes("messaging.settle_up_reminder(")) {
      if (dbFails) throw new Error("db down");
      return [{ answer }];
    }
    return [];
  });
  const pushed: Parameters<PushPort["send"]>[0][] = [];
  const push: PushPort = {
    send: async (message) => {
      if (pushFails) throw new Error("push service down");
      pushed.push(message);
    },
  };
  const lines: LogLine[] = [];
  const reporter = createFakeErrorReporter();
  const messaging = createMessagingModule({
    emailCap: createTestEmailCap(),
    uses: createTestUses(),
    db,
    push,
    logger: recordingLogger(lines),
    errorReporter: reporter,
    emailLinks: { secret: "test-email-link-secret-0123456789abcdef", publicApiUrl: "https://x" },
    pushReceipts: { read: async () => new Map() },
    email: outsideTransaction("email", {
      send: async () => ({ providerMessageId: "fake-1" }),
    }),
  } as Parameters<typeof createMessagingModule>[0]);
  const workerLines: LogLine[] = [];
  const worker = createQueueWorker({
    db,
    handlers: messagingQueueHandlers(messaging),
    logger: recordingLogger(workerLines),
    errorReporter: reporter,
  });
  const runItem = async () => {
    due = [reminderItem(payload)];
    await worker.runDue();
  };
  const marked = (step: "queue_done" | "queue_failed") =>
    db.calls.filter((call) => call.text.includes(step));
  const reminderCalls = () =>
    db.calls.filter((call) => call.text.includes("messaging.settle_up_reminder("));
  return { runItem, marked, reminderCalls, pushed, lines, reporter };
}

describe("settle-up reminder handler", () => {
  it("Given an ok answer with one row to push and one held, when the worker runs the item, then one push goes with that person's words and the item is done", async () => {
    const { runItem, marked, reminderCalls, pushed } = setup();

    await runItem();

    expect(reminderCalls().map((call) => [call.params, call.userId])).toEqual([
      [[BUSINESS, DAY], "system"],
    ]);
    expect(pushed).toEqual([
      {
        userId: OLIVE,
        businessId: BUSINESS,
        notificationId: OLIVE_ROW,
        category: "settle_up_day",
        jobId: null,
        text: { title: "Settle-up day at Lock Pros", body: "Dani owes you $310" },
      },
    ]);
    expect(marked("queue_done").map((call) => call.params[0])).toEqual([QUEUE_ITEM]);
    expect(marked("queue_failed")).toHaveLength(0);
  });

  it.each(["not_today", "day_changed"])(
    "Given a skipped answer, when the worker runs the item, then nothing is pushed and the item is done (%s)",
    async (reason) => {
      const { runItem, marked, pushed } = setup({ answer: skipped(reason) });

      await runItem();

      expect(pushed).toEqual([]);
      expect(marked("queue_done").map((call) => call.params[0])).toEqual([QUEUE_ITEM]);
    },
  );

  it("Given the database fails, when the worker runs the item, then the queue tries again", async () => {
    const { runItem, marked, pushed } = setup({ dbFails: true });

    await runItem();

    expect(pushed).toEqual([]);
    expect(marked("queue_failed").map((call) => call.params)).toEqual([
      [QUEUE_ITEM, expect.stringContaining("db down")],
    ]);
    expect(marked("queue_done")).toHaveLength(0);
  });

  it.each([
    ["sent", {}, "ok", 2],
    ["skipped", { answer: skipped("day_changed") }, "skipped", 0],
    ["push failed", { pushFails: true }, "ok", 2],
  ] as const)(
    "Given any send, skip or failed push, when the logs and reports are read, then they never hold an amount, a name or a person's id (%s)",
    async (name, given, outcome, count) => {
      const { runItem, marked, lines, reporter } = setup(given);

      await runItem();

      expect(marked("queue_done")).toHaveLength(1);
      expect(reporter.captured).toHaveLength(name === "push failed" ? 1 : 0);
      expect(lines.map((line) => line.fields)).toContainEqual(
        expect.objectContaining({ businessId: BUSINESS, day: DAY, outcome, count }),
      );
      const written = JSON.stringify([lines, reporter.captured]);
      for (const secret of [OLIVE, MIA, DANI, "Lock Pros", "Dani", "Olive", "310", "99"]) {
        expect(written, secret).not.toContain(secret);
      }
    },
  );
});

// B294 acceptance "Handler (API, with fakes)": the queue worker runs a 'messaging.evening_summary'
// item through the handler messaging exports (messagingQueueHandlers), which calls
// messaging.evening_summary with no caller and pushes the summary words. The database is a fake
// that answers platform.claim_queue with the item and messaging.evening_summary like the real one
// (supabase/tests/evening_summary.sql).
// Spec: agent-os/specs/2026-12-20-1800-evening-summary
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
const OLIVE_ROW = "0193b6a0-7c00-7000-8000-0000000000e1";
const MIA_ROW = "0193b6a0-7c00-7000-8000-0000000000e2";
const DAY = "2026-12-20";

/** A 'messaging.evening_summary' row as platform.claim_queue answers it (no requester). */
const summaryItem = (payload: unknown = { day: DAY }) => ({
  id: QUEUE_ITEM,
  business_id: BUSINESS,
  kind: "messaging.evening_summary",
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
  category: "evening_summary",
  job_id: null,
  created_at: "2026-12-21T00:00:01.123456+00:00",
  read_at: null,
  push,
});

/** What messaging.evening_summary answers: Olive pushes now, Mia is in quiet hours. */
const sent = {
  outcome: "ok",
  businessName: "Lock Pros",
  summary: {
    day: DAY,
    jobs_done: 5,
    money_in: [
      { method: "cash", cents: 80000 },
      { method: "card", cents: 44000 },
    ],
    open: 3,
    stuck: 1,
  },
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
    if (text.includes("messaging.evening_summary(")) {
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
    due = [summaryItem(payload)];
    await worker.runDue();
  };
  const marked = (step: "queue_done" | "queue_failed") =>
    db.calls.filter((call) => call.text.includes(step));
  const summaryCalls = () =>
    db.calls.filter((call) => call.text.includes("messaging.evening_summary("));
  return { runItem, marked, summaryCalls, pushed, lines, reporter };
}

describe("evening summary handler", () => {
  it("Given a 'messaging.evening_summary' item and an ok answer with one row to push and one held, when the worker runs it, then one push goes with category evening_summary, no job and the summary words, and the item is done", async () => {
    const { runItem, marked, summaryCalls, pushed } = setup();

    await runItem();

    expect(summaryCalls().map((call) => [call.params, call.userId])).toEqual([
      [[BUSINESS, DAY], "system"],
    ]);
    expect(pushed).toEqual([
      {
        userId: OLIVE,
        businessId: BUSINESS,
        notificationId: OLIVE_ROW,
        category: "evening_summary",
        jobId: null,
        text: {
          title: "Lock Pros today",
          body: "5 jobs done · $1,240 in: cash $800, card $440 · 3 open · 1 stuck",
        },
      },
    ]);
    expect(marked("queue_done").map((call) => call.params[0])).toEqual([QUEUE_ITEM]);
    expect(marked("queue_failed")).toHaveLength(0);
  });

  it.each(["already_sent", "too_late", "not_due", "not_found"])(
    "Given a skipped answer (already_sent, too_late, not_due, not_found), when the worker runs the item, then nothing is pushed and the item is done (%s)",
    async (reason) => {
      const { runItem, marked, summaryCalls, pushed } = setup({ answer: skipped(reason) });

      await runItem();

      expect(summaryCalls()).toHaveLength(1);
      expect(pushed).toEqual([]);
      expect(marked("queue_done").map((call) => call.params[0])).toEqual([QUEUE_ITEM]);
      expect(marked("queue_failed")).toHaveLength(0);
    },
  );

  it("Given the database fails, when the worker runs the item, then the handler throws so the queue retries", async () => {
    const { runItem, marked, summaryCalls, pushed } = setup({ dbFails: true });

    await runItem();

    expect(summaryCalls()).toHaveLength(1);
    expect(pushed).toEqual([]);
    expect(marked("queue_failed").map((call) => call.params)).toEqual([
      [QUEUE_ITEM, expect.stringContaining("db down")],
    ]);
    expect(marked("queue_done")).toHaveLength(0);
  });

  it("Given the push fails, when the worker runs the item, then the handler does not throw and the error is logged and reported without the words", async () => {
    const { runItem, marked, summaryCalls, lines, reporter } = setup({ pushFails: true });

    await runItem();

    expect(summaryCalls()).toHaveLength(1);
    expect(marked("queue_done").map((call) => call.params[0])).toEqual([QUEUE_ITEM]);
    expect(marked("queue_failed")).toHaveLength(0);
    expect(lines.filter((line) => line.level === "error")).toHaveLength(1);
    expect(reporter.captured).toHaveLength(1);
    const written = JSON.stringify([lines, reporter.captured]);
    for (const words of ["Lock Pros", "jobs done", "$1,240", "$800", "today"]) {
      expect(written, words).not.toContain(words);
    }
  });

  it.each([
    ["ok", sent, 2],
    ["already_sent", skipped("already_sent"), 0],
    ["too_late", skipped("too_late"), 0],
    ["not_due", skipped("not_due"), 0],
    ["not_found", skipped("not_found"), 0],
  ] as const)(
    "Given any send or skip, when the log lines are read, then they have businessId, day, outcome and count, and never an amount, the business name or a person's id (%s)",
    async (_case, answer, count) => {
      const { runItem, lines, reporter } = setup({ answer: answer as Record<string, unknown> });

      await runItem();

      expect(
        lines.some(
          (line) =>
            line.fields.businessId === BUSINESS &&
            line.fields.day === DAY &&
            line.fields.outcome === answer.outcome &&
            line.fields.count === count,
        ),
        JSON.stringify(lines),
      ).toBe(true);
      const written = JSON.stringify([lines, reporter.captured]);
      for (const secret of [
        OLIVE,
        MIA,
        "userId",
        "user_id",
        "Lock Pros",
        "80000",
        "44000",
        "124000",
        "$",
      ]) {
        expect(written, secret).not.toContain(secret);
      }
    },
  );

  it("Given a payload with no valid day, when the worker runs the item, then it is refused by the kind's schema", async () => {
    const { runItem, marked, summaryCalls, pushed } = setup({ payload: { day: "not-a-day" } });

    await runItem();

    expect(summaryCalls()).toHaveLength(0);
    expect(pushed).toEqual([]);
    expect(marked("queue_failed").map((call) => call.params)).toEqual([
      [
        QUEUE_ITEM,
        expect.stringMatching(/payload for messaging\.evening_summary does not match at day/),
      ],
    ]);
    expect(JSON.stringify(marked("queue_failed"))).not.toContain("not-a-day");
    expect(marked("queue_done")).toHaveLength(0);
  });
});

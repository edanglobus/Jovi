// B360 acceptance "Read the receipts" and "Keep tickets on send" (API, with fakes): the queue
// worker runs a 'messaging.read_push_receipts' item through the handler messaging exports
// (messagingQueueHandlers). The receipts reader is a fake of the push integration's PushReceipts
// port (the Expo reader itself: integrations/push/expo-receipts.test.ts); the database is a fake
// that answers like supabase/tests/push_receipts.sql, read the way the push tokens repo reads
// (`select messaging.<fn>(...) as answer`).
// Spec: agent-os/specs/2026-12-22-1603-push-receipts
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../platform/db";
import type { LogFields, Logger } from "../../../platform/logger";
import { createFakeErrorReporter } from "../../../platform/monitoring";
import { outsideTransaction } from "../../../platform/outside-transaction";
import { createQueueWorker } from "../../../platform/queue";
import { createTestEmailCap, createTestUses } from "../../../platform/testing";
import { createMessagingModule, createPushDevices, messagingQueueHandlers } from "../index";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const QUEUE_ITEM = "0193b6a0-7c00-7000-8000-0000000000f3";
const NOTIFICATION = "0193b6a0-7c00-7000-8000-0000000000d1";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const PHONE = "ExponentPushToken[phone-aaaaaaaa]";

/** A 'messaging.read_push_receipts' row as platform.claim_queue answers it (no requester). */
const readItem = (payload: unknown = {}) => ({
  id: QUEUE_ITEM,
  business_id: BUSINESS,
  kind: "messaging.read_push_receipts",
  payload,
  tries: 1,
  state: "waiting",
  requested_by: null,
  run_at: "2026-12-22T16:19:00.000Z",
});

type Receipt = { ok: true } | { ok: false; error: string };
const ok: Receipt = { ok: true };
const failed = (error: string): Receipt => ({ ok: false, error });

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
  due = [] as string[],
  receipts = {} as Record<string, Receipt>,
  settled = { forgotten: 0, expired: 0 },
  readFails = undefined as Error | undefined,
}: {
  due?: string[];
  receipts?: Record<string, Receipt>;
  settled?: { forgotten: number; expired: number };
  readFails?: Error;
} = {}) {
  let claimable: unknown[] = [];
  const db = createFakeDb((text) => {
    if (text.includes("claim_queue")) return claimable.splice(0, 1);
    if (text.includes("queue_failed")) return [{ state: "waiting" }];
    if (text.includes("queue_done")) return [];
    if (text.includes("messaging.due_push_tickets(")) return [{ answer: due }];
    if (text.includes("messaging.settle_push_tickets(")) return [{ answer: settled }];
    return [];
  });
  // What read() was asked: one list of ticket ids per call.
  const calls: string[][] = [];
  const pushReceipts = {
    read: async (ticketIds: string[]) => {
      calls.push([...ticketIds]);
      if (readFails) throw readFails;
      return new Map(
        ticketIds.flatMap((id) => (receipts[id] ? [[id, receipts[id]] as const] : [])),
      );
    },
  };
  const lines: LogLine[] = [];
  const reporter = createFakeErrorReporter();
  const messaging = createMessagingModule({
    emailCap: createTestEmailCap(),
    uses: createTestUses(),
    db,
    push: { send: async () => undefined },
    pushReceipts,
    logger: recordingLogger(lines),
    errorReporter: reporter,
    emailLinks: { secret: "test-email-link-secret-0123456789abcdef", publicApiUrl: "https://x" },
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
  const runItem = async (payload: unknown = {}) => {
    claimable = [readItem(payload)];
    await worker.runDue();
  };
  const dbCalls = (name: string) => db.calls.filter((call) => call.text.includes(name));
  const settles = () => dbCalls("messaging.settle_push_tickets(");
  const settledLists = () =>
    settles().map((call) => ({
      business: call.params[0],
      done: [...(call.params[1] as string[])].sort(),
      gone: [...(call.params[2] as string[])].sort(),
    }));
  const sentIds = () => calls;
  const handlerLines = () => lines;
  const summary = () => lines.find((line) => line.level === "info" && "ok" in line.fields);
  return {
    runItem,
    calls,
    sentIds,
    dbCalls,
    settles,
    settledLists,
    lines: handlerLines,
    workerLines,
    summary,
    reporter,
  };
}

const marked = (dbCalls: (name: string) => { params: readonly unknown[] }[], step: string) =>
  dbCalls(step).map((call) => call.params[0]);

describe("read push receipts handler", () => {
  it("Given due tickets, when the read item runs, then one call goes to Expo's getReceipts url with the access token as Bearer and the due ids", async () => {
    const { runItem, sentIds, dbCalls } = setup({
      due: ["ticket-1", "ticket-2"],
      receipts: { "ticket-1": ok, "ticket-2": ok },
    });

    await runItem();

    expect(
      dbCalls("messaging.due_push_tickets(").map((call) => [call.params, call.userId]),
    ).toEqual([[[BUSINESS, 1000], "system"]]);
    expect(sentIds()).toEqual([["ticket-1", "ticket-2"]]);
    expect(marked(dbCalls, "queue_done")).toEqual([QUEUE_ITEM]);
  });

  it("Given more than 1000 due tickets, when the read item runs, then it reads the 1000 oldest and the rest stay for the next item", async () => {
    // due_push_tickets answers the 1000 oldest (the SQL caps it at max).
    const due = Array.from({ length: 1000 }, (_, i) => `ticket-${String(i).padStart(4, "0")}`);
    const { runItem, sentIds, dbCalls, settledLists } = setup({
      due,
      receipts: Object.fromEntries(due.map((id) => [id, ok])),
    });

    await runItem();

    expect(dbCalls("messaging.due_push_tickets(").map((call) => call.params[1])).toEqual([1000]);
    expect(sentIds()).toEqual([due]);
    expect(settledLists()).toEqual([{ business: BUSINESS, done: [...due].sort(), gone: [] }]);
  });

  it("Given an ok receipt, when the item ends, then that ticket is gone", async () => {
    const { runItem, settledLists, dbCalls } = setup({
      due: ["ticket-ok"],
      receipts: { "ticket-ok": ok },
    });

    await runItem();

    expect(settledLists()).toEqual([{ business: BUSINESS, done: ["ticket-ok"], gone: [] }]);
    expect(dbCalls("messaging.settle_push_tickets(").map((call) => call.userId)).toEqual([
      "system",
    ]);
    expect(marked(dbCalls, "queue_done")).toEqual([QUEUE_ITEM]);
  });

  it("Given a `DeviceNotRegistered` receipt, when the item ends, then the token of that ticket is forgotten (its other tickets go with it) and the person's other tokens stay", async () => {
    const { runItem, settledLists, summary } = setup({
      due: ["ticket-gone", "ticket-ok"],
      receipts: { "ticket-gone": failed("DeviceNotRegistered"), "ticket-ok": ok },
      settled: { forgotten: 1, expired: 0 },
    });

    await runItem();

    expect(settledLists()).toEqual([
      { business: BUSINESS, done: ["ticket-ok"], gone: ["ticket-gone"] },
    ]);
    expect(summary()?.fields).toMatchObject({ ok: 1, gone: 1, forgotten: 1 });
  });

  it("Given a receipt with another error (`MessageTooBig`, `MessageRateExceeded`), when the item ends, then the ticket is gone, the token stays, and one warn line has the count per error code", async () => {
    const { runItem, settledLists, lines, reporter } = setup({
      due: ["ticket-big-1", "ticket-big-2", "ticket-rate"],
      receipts: {
        "ticket-big-1": failed("MessageTooBig"),
        "ticket-big-2": failed("MessageTooBig"),
        "ticket-rate": failed("MessageRateExceeded"),
      },
    });

    await runItem();

    expect(settledLists()).toEqual([
      {
        business: BUSINESS,
        done: ["ticket-big-1", "ticket-big-2", "ticket-rate"],
        gone: [],
      },
    ]);
    const warns = lines().filter((line) => line.level === "warn");
    expect(warns).toHaveLength(1);
    expect(Object.values(warns[0]?.fields ?? {})).toContainEqual({
      MessageTooBig: 2,
      MessageRateExceeded: 1,
    });
    expect(lines().filter((line) => line.level === "error")).toEqual([]);
    expect(reporter.captured).toEqual([]);
  });

  it.each(["InvalidCredentials", "MismatchSenderId"])(
    "Given an `InvalidCredentials` or `MismatchSenderId` receipt, when the item ends, then it is logged at error level and reported, with no token, ticket id or message (%s)",
    async (code) => {
      const { runItem, lines, reporter, settledLists } = setup({
        due: ["ticket-keys-1", "ticket-ok-2"],
        receipts: { "ticket-keys-1": failed(code), "ticket-ok-2": ok },
      });

      await runItem();

      expect(lines().filter((line) => line.level === "error")).toHaveLength(1);
      expect(reporter.captured).toHaveLength(1);
      expect(JSON.stringify([lines(), reporter.captured])).toContain(code);
      const written = JSON.stringify([
        lines(),
        reporter.captured,
        String(reporter.captured[0]?.error),
      ]);
      for (const secret of [PHONE, "ticket-keys-1", "ticket-ok-2", "registered push", ANN]) {
        expect(written, secret).not.toContain(secret);
      }
      expect(settledLists()).toHaveLength(1);
    },
  );

  it("Given a due ticket with no receipt yet, when the item ends, then the ticket stays and is read again next time", async () => {
    const { runItem, settledLists, summary } = setup({
      due: ["ticket-ok", "ticket-later"],
      receipts: { "ticket-ok": ok },
    });

    await runItem();

    expect(settledLists()).toEqual([{ business: BUSINESS, done: ["ticket-ok"], gone: [] }]);
    expect(summary()?.fields).toMatchObject({ ok: 1, waiting: 1 });
  });

  it("Given a ticket sent 24 hours ago or more, when the item ends, then it is gone and counted as expired", async () => {
    // settle_push_tickets deletes the business's tickets past 24 hours and counts them.
    const { runItem, settles, summary } = setup({
      due: ["ticket-old"],
      receipts: {},
      settled: { forgotten: 0, expired: 1 },
    });

    await runItem();

    expect(settles()).toHaveLength(1);
    expect(summary()?.fields).toMatchObject({ waiting: 1, expired: 1 });
  });

  it("Given no due ticket, when the item runs, then no request goes to Expo", async () => {
    const { runItem, calls, dbCalls } = setup({ due: [] });

    await runItem();

    expect(dbCalls("messaging.due_push_tickets(")).toHaveLength(1);
    expect(calls).toEqual([]);
    expect(marked(dbCalls, "queue_done")).toEqual([QUEUE_ITEM]);
  });

  it("Given a business whose only tickets were sent 24 hours ago or more, when the read item runs, then they are gone and counted as expired, no request goes to Expo, and the next plan adds no item", async () => {
    // due_push_tickets leaves out tickets past 24 hours; only settle deletes them (the plan side:
    // supabase/tests/push_receipts.sql).
    const { runItem, calls, settledLists, lines } = setup({
      due: [],
      settled: { forgotten: 0, expired: 2 },
    });

    await runItem();

    expect(calls).toEqual([]);
    expect(settledLists()).toEqual([{ business: BUSINESS, done: [], gone: [] }]);
    expect(lines()).toContainEqual(
      expect.objectContaining({ level: "info", fields: expect.objectContaining({ expired: 2 }) }),
    );
  });

  it("Given getReceipts answers 401 or 403, any other status (400, 413, 422, 429, 5xx), an `errors` list or a bad answer, or the network fails or times out, when the item runs, then it throws (`not_allowed` or `unavailable`) so the queue retries, and every ticket stays", async () => {
    // The reader throws PushSendFailed (not_allowed or unavailable): expo-receipts.test.ts.
    const readError = new Error("Push provider answered 503");
    const { runItem, settles, dbCalls, workerLines } = setup({
      due: ["ticket-1"],
      readFails: readError,
    });

    await runItem();

    expect(settles()).toEqual([]);
    expect(marked(dbCalls, "queue_failed")).toEqual([QUEUE_ITEM]);
    expect(marked(dbCalls, "queue_done")).toEqual([]);
    const thrown = workerLines.find((line) => line.message === "queue item failed")?.fields.error;
    expect(thrown).toBe(readError);
  });

  it("Given a receipt, when the item logs, then the line holds counts, the queue item id and the business id only: never a token, ticket id, Expo message or person id", async () => {
    const { runItem, lines, summary, reporter } = setup({
      due: ["ticket-ok", "ticket-gone", "ticket-big", "ticket-later"],
      receipts: {
        "ticket-ok": ok,
        "ticket-gone": failed("DeviceNotRegistered"),
        "ticket-big": failed("MessageTooBig"),
      },
      settled: { forgotten: 1, expired: 0 },
    });

    await runItem();

    expect(summary()?.fields).toEqual({
      queueItemId: QUEUE_ITEM,
      businessId: BUSINESS,
      ok: 1,
      gone: 1,
      failed: 1,
      waiting: 1,
      expired: 0,
      forgotten: 1,
    });
    const written = JSON.stringify([lines(), reporter.captured]);
    for (const secret of [
      PHONE,
      "ExponentPushToken",
      "ticket-ok",
      "ticket-gone",
      "ticket-big",
      "ticket-later",
      "registered push",
      ANN,
      "userId",
    ]) {
      expect(written, secret).not.toContain(secret);
    }
  });

  it("Given a payload that is not `{}`, when the worker runs the item, then it is refused by the kind's schema", async () => {
    const { runItem, dbCalls, calls } = setup({ due: ["ticket-1"] });

    await runItem({ ids: ["ticket-1"] });

    expect(dbCalls("messaging.due_push_tickets(")).toEqual([]);
    expect(calls).toEqual([]);
    expect(dbCalls("queue_failed").map((call) => call.params)).toEqual([
      [QUEUE_ITEM, expect.stringMatching(/payload for messaging\.read_push_receipts/)],
    ]);
  });
});

describe("push devices keep tickets", () => {
  it("Given a push to a person with 2 tokens, when Expo answers 2 ok tickets with ids, then both tickets are kept with the notification's business and their token", async () => {
    const db = createFakeDb(() => []);
    const devices = createPushDevices(db);

    await devices.keepTickets(NOTIFICATION, [
      { ticketId: "ticket-phone-1", token: PHONE },
      { ticketId: "ticket-tablet-2", token: "ExpoPushToken[tablet-bbbbbbbb]" },
    ]);

    const keeps = db.calls.filter((call) => call.text.includes("messaging.keep_push_tickets("));
    expect(keeps.map((call) => [call.userId, call.params[0]])).toEqual([["system", NOTIFICATION]]);
    const sent = keeps[0]?.params[1];
    expect(typeof sent === "string" ? JSON.parse(sent) : sent).toEqual([
      { id: "ticket-phone-1", token: PHONE },
      { id: "ticket-tablet-2", token: "ExpoPushToken[tablet-bbbbbbbb]" },
    ]);
  });
});

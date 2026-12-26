// B451 acceptance "The handler": what the queue handlers of documents settle after an invoice email
// was sent, refused or parked. The database is a fake that answers like the real one
// (supabase/tests/invoice_email_failed.sql); the emails are composed by messaging as in the app.
// Then B452: the PDF that is emailed for a paid invoice, next to the one that is saved.
// Specs: agent-os/specs/2026-12-23-0321-invoice-email-failed, 2026-12-23-0850-invoice-pdf-paid-logo,
// 2026-12-26-0140-invoice-too-big
import { describe, expect, it } from "vitest";
import {
  createFakeEmailSender,
  type EmailMessage,
  EmailSendFailed,
} from "../../../../integrations/email";
import { createFakePdfWriter, PdfTooBig } from "../../../../integrations/pdf";
import { createFakeFileStorage } from "../../../../integrations/storage";
import { createFakeDb } from "../../../../platform/db";
import type { LogFields, Logger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { outsideTransaction } from "../../../../platform/outside-transaction";
import { createQueueWorker } from "../../../../platform/queue";
import { createMemoryRateLimits } from "../../../../platform/rate-limit";
import { createTestEmailCap } from "../../../../platform/testing";
import { TryLater } from "../../../../platform/try-later";
import { createMessagingModule } from "../../../messaging";
import { createDocumentsModule, documentsQueueHandlers } from "../../index";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const INVOICE = "0193b6a0-7c00-7000-8000-0000000000e1";
const EMAIL = "0193b6a0-7c00-7000-8000-0000000000e2";
const QUEUE_ITEM = "0193b6a0-7c00-7000-8000-0000000000f1";
const SETTLED_SENT = [BUSINESS, INVOICE, EMAIL, false];
const SETTLED_FAILED = [BUSINESS, INVOICE, EMAIL, true];

/** Rows as platform.claim_queue answers them (no requester). */
const row = (kind: string, payload: object) => ({
  id: QUEUE_ITEM,
  business_id: BUSINESS,
  kind,
  payload: { invoiceId: INVOICE, emailId: EMAIL, ...payload },
  tries: 1,
  state: "waiting",
  requested_by: null,
  run_at: "2026-12-23T06:00:00.000Z",
});
const emailItem = () => row("documents.email_invoice", { paid: false, logoId: null });
/** A resend of the invoice sent on Dec 22, after it was marked paid with cash on Dec 24. */
const paidItem = () =>
  row("documents.email_invoice", {
    paid: true,
    logoId: null,
    paidMark: { on: "2026-12-24", with: "cash" },
  });
const failedItem = () => row("documents.invoice_email_failed", {});

/** What documents.invoice_to_email answers. */
const ready = (changes: object = {}) => ({
  outcome: "ready",
  invoice: {
    number: 1042,
    replaced: false,
    issued_on: "2026-12-22",
    sent_at: "2026-12-22T18:00:00+00:00",
    sent_to: "carla@example.com",
    business: {
      name: "Lone Star Locks",
      phone: "+15125550100",
      address: {
        street: "100 Congress Ave",
        unit: null,
        city: "Austin",
        region: "TX",
        postal_code: "78701",
        country: "US",
      },
    },
    customer_name: "Carla Customer",
    job_address: "1 Main St, Austin",
    lines: [{ text: "Rekey cylinder", quantity: 2, unit_cents: 4500, total_cents: 9000 }],
    subtotal_cents: 9000,
    tax_basis_points: 825,
    tax_cents: 743,
    total_cents: 9743,
    note: null,
    paid_with: null,
    ...changes,
  },
});

interface LogLine {
  level: string;
  message: string;
  fields: LogFields;
}

/** Keeps every line with the fields of its child loggers, so a test reads what would be written. */
function recordingLogger(lines: LogLine[], bound: LogFields = {}): Logger {
  const at =
    (level: string) =>
    (message: string, fields: LogFields = {}) => {
      lines.push({ level, message, fields: { ...bound, ...fields } });
    };
  return {
    debug: at("debug"),
    info: at("info"),
    warn: at("warn"),
    error: at("error"),
    fatal: at("fatal"),
    child: (fields) => recordingLogger(lines, { ...bound, ...fields }),
  };
}

/** The database's answer, or its error. */
function answered(answer: object | Error) {
  if (answer instanceof Error) throw answer;
  return [{ answer }];
}

function setup() {
  let due: unknown[] = [];
  const steps: string[] = [];
  /** A test swaps these between two runs. */
  const world = {
    facts: ready() as object,
    /** What it answers from the second read on, when it changed since the first. */
    factsAtSend: undefined as object | undefined,
    settles: { outcome: "unchanged" } as object | Error,
    refusal: undefined as Error | undefined,
    holds: { outcome: "held" } as object | Error,
    /** Thrown instead of building a document with this status; any status when none is named. */
    noPdf: undefined as { error: Error; status?: string } | undefined,
  };
  let reads = 0;
  const db = createFakeDb((text) => {
    if (text.includes("claim_queue")) return due.splice(0, 1);
    if (text.includes("queue_failed")) return [{ state: "waiting" }];
    if (text.includes("invoice_to_email")) {
      reads += 1;
      return [{ answer: (reads > 1 && world.factsAtSend) || world.facts }];
    }
    if (text.includes("hold_invoice_email")) return answered(world.holds);
    if (text.includes("settle_invoice_email")) {
      steps.push("settle");
      return answered(world.settles);
    }
    return [];
  });
  const tried: EmailMessage[] = [];
  const sender = createFakeEmailSender();
  const email = outsideTransaction("email", {
    async send(message: EmailMessage) {
      steps.push("email");
      tried.push(structuredClone(message));
      if (world.refusal) throw world.refusal;
      return sender.send(message);
    },
  });
  const lines: LogLine[] = [];
  const logger = recordingLogger(lines);
  const reporter = createFakeErrorReporter();
  const pdf = createFakePdfWriter();
  const files = createFakeFileStorage();
  const messaging = createMessagingModule({
    emailCap: createTestEmailCap(),
    db,
    push: { send: async () => undefined },
    logger,
    errorReporter: reporter,
    emailLinks: { secret: "test-email-link-secret-0123456789abcdef", publicApiUrl: "https://x" },
    pushReceipts: { read: async () => new Map() },
    email,
  } as Parameters<typeof createMessagingModule>[0]);
  const documents = createDocumentsModule({
    db,
    outbox: { deliverDue: async () => undefined },
    rateLimits: createMemoryRateLimits(),
  });
  const worker = createQueueWorker({
    db,
    handlers: documentsQueueHandlers(documents, {
      pdf: {
        async write(document) {
          const { noPdf } = world;
          if (noPdf && document.status.includes(noPdf.status ?? "")) throw noPdf.error;
          return pdf.write(document);
        },
      },
      writer: files,
      sendInvoiceEmail: messaging.sendInvoiceEmail,
      logger,
      errorReporter: reporter,
    }),
    logger: recordingLogger([]),
    errorReporter: reporter,
  });
  const runItem = async (item: unknown) => {
    due = [item];
    await worker.runDue();
  };
  /** How each run ended for the queue, in order. */
  const marks = () =>
    db.calls.flatMap(({ text }) => /queue_done|queue_failed/.exec(text)?.map(String) ?? []);
  /** The params of each settle: business, invoice, email, failed. */
  const settled = () =>
    db.calls.filter(({ text }) => text.includes("settle_invoice_email")).map((c) => c.params);
  /** Each saved wait: business, invoice, email, until. */
  const held = () =>
    db.calls
      .filter(({ text }) => text.includes("hold_invoice_email"))
      .map(({ params }) => [...params.slice(0, 3), new Date(params[3] as string | Date)]);
  /** What the queue is told to wait for: item, until. A try is given back. */
  const later = () =>
    db.calls.filter(({ text }) => text.includes("queue_later")).map((call) => call.params);
  /** The document a file was built from: the fake writer numbers its files by document. */
  const documentIn = (bytes: Uint8Array | undefined) =>
    pdf.built[Number(new TextDecoder().decode(bytes).replace("%PDF-fake ", "")) - 1];
  const saved = () =>
    files.calls.flatMap((call) => (call.op === "put" ? [documentIn(call.bytes)] : []));
  const emailed = () => sender.sent.map((email) => documentIn(email.attachments?.[0]?.bytes));
  return {
    world,
    runItem,
    marks,
    settled,
    held,
    later,
    steps,
    tried,
    sender,
    lines,
    reporter,
    saved,
    emailed,
  };
}

describe("an invoice email that failed for good", () => {
  it.each(["rejected", "not_allowed"] as const)(
    "Given a provider that refuses the email (%s), when the item runs, then it is settled as failed, the error is reported as today and the item is not tried again",
    async (reason) => {
      const { world, runItem, marks, settled, reporter } = setup();
      const refusal = new EmailSendFailed(reason, 422);
      world.refusal = refusal;
      world.settles = { outcome: "failed", notifications: 2 };

      await runItem(emailItem());

      expect(settled()).toEqual([SETTLED_FAILED]);
      expect(reporter.captured).toEqual([
        {
          error: refusal,
          context: {
            queueItemId: QUEUE_ITEM,
            businessId: BUSINESS,
            invoiceId: INVOICE,
            emailId: EMAIL,
            reason,
          },
        },
      ]);
      expect(marks()).toEqual(["queue_done"]);
    },
  );

  it("Given a provider that is down, when the item runs, then it throws and settles nothing; once it is up the next try settles", async () => {
    const { world, runItem, marks, settled } = setup();
    world.refusal = new EmailSendFailed("unavailable", 503);

    await runItem(emailItem());
    const whileDown = { marks: marks(), settled: settled() };
    world.refusal = undefined;
    await runItem(emailItem());

    expect(whileDown).toEqual({ marks: ["queue_failed"], settled: [] });
    expect(marks()).toEqual(["queue_failed", "queue_done"]);
    expect(settled()).toEqual([SETTLED_SENT]);
  });

  it("Given an email that went out, when the item runs, then it is settled as sent after the send", async () => {
    const { runItem, marks, settled, steps } = setup();

    await runItem(emailItem());

    expect(steps).toEqual(["email", "settle"]);
    expect(settled()).toEqual([SETTLED_SENT]);
    expect(marks()).toEqual(["queue_done"]);
  });

  it("Given settling throws after a send, when the item runs again, then the email has the same key and body", async () => {
    const { world, runItem, marks, tried } = setup();
    world.settles = new Error("db down");

    await runItem(emailItem());
    world.settles = { outcome: "unchanged" };
    await runItem(emailItem());

    expect(marks()).toEqual(["queue_failed", "queue_done"]);
    expect(tried).toHaveLength(2);
    expect(tried[0]?.idempotencyKey).toBe(`invoice-${EMAIL}`);
    expect(tried[1]).toEqual(tried[0]);
  });

  it("Given a skipped or replaced invoice, when the item runs, then nothing is settled; the next one that is emailed is", async () => {
    const { world, runItem, marks, settled, sender } = setup();

    for (const facts of [
      { outcome: "skipped", reason: "erased" },
      { outcome: "skipped", reason: "not_found" },
      ready({ replaced: true }),
    ]) {
      world.facts = facts;
      await runItem(emailItem());
    }
    const notEmailed = { sent: sender.sent.length, settled: settled() };
    world.facts = ready();
    await runItem(emailItem());

    expect(notEmailed).toEqual({ sent: 0, settled: [] });
    expect(settled()).toEqual([SETTLED_SENT]);
    expect(marks()).toEqual(Array(4).fill("queue_done"));
  });

  it("Given a `documents.invoice_email_failed` item, when it runs, then it is settled as failed, and the log has ids, the outcome and the count only", async () => {
    const { world, runItem, marks, settled, tried, lines } = setup();
    world.settles = { outcome: "failed", notifications: 2 };

    await runItem(failedItem());

    expect(settled()).toEqual([SETTLED_FAILED]);
    expect(marks()).toEqual(["queue_done"]);
    expect(tried).toEqual([]);
    expect(lines.map((line) => line.fields)).toEqual([
      {
        queueItemId: QUEUE_ITEM,
        businessId: BUSINESS,
        invoiceId: INVOICE,
        emailId: EMAIL,
        outcome: "failed",
        count: 2,
      },
    ]);
  });
});

describe("the paid copy of an invoice", () => {
  it('Given an invoice sent unpaid on Dec 22 and marked paid with cash on Dec 24, when it is resent, then the emailed PDF says "Total" and "Paid Dec 24, 2026 · Cash", not "Total due" or "Due on receipt", and its number, date, lines and sums are as before', async () => {
    const { runItem, marks, saved, emailed } = setup();

    await runItem(emailItem());
    await runItem(paidItem());

    expect(marks()).toEqual(["queue_done", "queue_done"]);
    const [asSent, copy] = emailed();
    expect(asSent).toMatchObject({ number: "No. 1042", date: "Dec 22, 2026" });
    expect(asSent?.status).toBe("Due on receipt");
    expect(copy).toEqual({
      ...asSent,
      sums: [
        { label: "Subtotal", value: "$90.00" },
        { label: "Tax 8.25%", value: "$7.43" },
        { label: "Total", value: "$97.43" },
      ],
      status: "Paid Dec 24, 2026 · Cash",
    });
    expect(saved()).toEqual([asSent, asSent]);
  });

  it('Given that resend, when the email is read, then it says "$97.43 paid. Thank you." and "The PDF is attached.", and not "as sent"', async () => {
    const { runItem, sender } = setup();

    await runItem(paidItem());

    expect(sender.sent).toHaveLength(1);
    for (const body of [sender.sent[0]?.text, sender.sent[0]?.html]) {
      expect(body).toContain("$97.43 paid. Thank you.");
      expect(body).toContain("The PDF is attached.");
      expect(body).not.toContain("as sent");
    }
  });
});

// B525. Spec: agent-os/specs/2026-12-25-1901-email-waits-for-tomorrow
describe("an invoice email that waits", () => {
  const until = new Date("2026-12-24T00:01:00.000Z");
  const WAITS = [[QUEUE_ITEM, until.toISOString()]];
  const warnings = (lines: LogLine[]) => lines.filter((line) => line.level === "warn");

  it("Given an email that is held back, when the item runs, then its wait is saved once and it still waits; one with room in the day saves none", async () => {
    const { world, runItem, marks, settled, held, later, lines, sender } = setup();
    world.refusal = new TryLater(until);

    await runItem(emailItem());
    const waiting = { held: held(), later: later(), marks: marks(), settled: settled() };
    world.refusal = undefined;
    await runItem(emailItem());

    expect(waiting).toEqual({
      held: [[BUSINESS, INVOICE, EMAIL, until]],
      later: WAITS,
      marks: [],
      settled: [],
    });
    expect(warnings(lines)).toEqual([]);
    expect([sender.sent.length, held().length]).toEqual([1, 1]);
  });

  it.each([
    ["newer_email", ready({ newer_email: true })],
    ["replaced", ready({ replaced: true })],
    ["erased", { outcome: "skipped", reason: "erased" }],
  ])(
    "Given an invoice email whose PDF is being made, when a newer one is asked for or the invoice is replaced or erased (%s), then the older is not sent",
    async (reason, atSend) => {
      const { world, runItem, marks, settled, saved, tried, lines } = setup();
      world.factsAtSend = atSend;

      await runItem(emailItem());

      expect([tried, settled(), marks()]).toEqual([[], [], ["queue_done"]]);
      expect(saved()).toHaveLength(1);
      expect(lines).toMatchObject([{ message: "invoice email skipped", fields: { reason } }]);
    },
  );

  it("Given a mark that can't be saved, when an email is held back, then it still waits, no try is spent and one warning is logged without address or name", async () => {
    const { world, runItem, marks, settled, held, later, lines } = setup();
    world.refusal = new TryLater(until);
    world.holds = new Error("db down");

    await runItem(emailItem());

    expect([held().length, later(), marks(), settled()]).toEqual([1, WAITS, [], []]);
    expect(warnings(lines)).toHaveLength(1);
    expect(warnings(lines)[0]?.fields).toMatchObject({ invoiceId: INVOICE, emailId: EMAIL });
    expect(JSON.stringify(lines)).not.toMatch(/carla|example\.com/i);
  });
});

// B704. Spec: agent-os/specs/2026-12-26-0140-invoice-too-big
describe("an invoice PDF over 1 MB", () => {
  const tooBig = () => new PdfTooBig();
  const IDS = { queueItemId: QUEUE_ITEM, businessId: BUSINESS, invoiceId: INVOICE, emailId: EMAIL };

  it("Given an invoice whose PDF is over 1 MB, when the item runs, then it is settled as failed at once, nothing is saved or emailed, and the item is not tried again", async () => {
    const { world, runItem, marks, settled, saved, tried } = setup();
    world.noPdf = { error: tooBig() };

    await runItem(emailItem());

    expect(settled()).toEqual([SETTLED_FAILED]);
    expect([saved(), tried]).toEqual([[], []]);
    expect(marks()).toEqual(["queue_done"]);
  });

  it("Given that invoice, when the item runs, then one error is logged and reported with the reason `pdf_too_big`, ids only", async () => {
    const { world, runItem, lines, reporter } = setup();
    const error = tooBig();
    world.noPdf = { error };

    await runItem(emailItem());

    const fields = { ...IDS, reason: "pdf_too_big" };
    expect(lines.filter((line) => line.level === "error")).toEqual([
      { level: "error", message: "invoice email failed", fields: { ...fields, error } },
    ]);
    expect(reporter.captured).toEqual([{ error, context: fields }]);
  });

  it("Given a paid copy over 1 MB, when the item runs, then the PDF as sent is saved, nothing is emailed and it is settled as failed", async () => {
    const { world, runItem, marks, settled, saved, tried } = setup();
    world.noPdf = { error: tooBig(), status: "Paid" };

    await runItem(paidItem());

    expect(saved()).toMatchObject([{ status: "Due on receipt" }]);
    expect(tried).toEqual([]);
    expect(settled()).toEqual([SETTLED_FAILED]);
    expect(marks()).toEqual(["queue_done"]);
  });

  it("Given a PDF that can't be built for another reason, when the item runs, then nothing is settled and the queue tries it again", async () => {
    const { world, runItem, marks, settled } = setup();
    world.noPdf = { error: new Error("font broke") };

    await runItem(emailItem());

    expect(settled()).toEqual([]);
    expect(marks()).toEqual(["queue_failed"]);
  });

  it("Given a PDF over 1 MB and settling that throws, when the item runs, then the queue tries it again", async () => {
    const { world, runItem, marks, settled } = setup();
    world.noPdf = { error: tooBig() };
    world.settles = new Error("db down");

    await runItem(emailItem());

    expect(settled()).toEqual([SETTLED_FAILED]);
    expect(marks()).toEqual(["queue_failed"]);
  });
});

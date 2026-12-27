// B681: the email to every admin after a write on the admin page, from the outbox to the email port.
// The database is a fake: one waiting event per admin, as a write leaves them. The real wiring is in
// adapters/http/admin.routes.db.test.ts.
// Spec: agent-os/specs/2026-12-25-2350-paid-features/b681.md
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type AppDeps, createApp } from "../../../app";
import { createFakeDb } from "../../../platform/db";
import {
  COUNTED_EMAILS_PER_DAY,
  EMAIL_CODES_PER_DAY,
  EMAIL_SPARE_PER_DAY,
} from "../../../platform/email-cap";
import { rejectAllTokens } from "../../../platform/http";
import { createLogger } from "../../../platform/logger";
import { createFakeErrorReporter } from "../../../platform/monitoring";
import { FIRST_EMAILS_PER_DAY, OTHER_EMAILS_PER_DAY } from "./email-admin-change";

const NOW = new Date("2026-12-28T15:00:00Z");
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const SUPPORT = "support@jovi.test";
const change = (n: number) => `0193b6a0-7c00-7000-8000-0000000c${String(n).padStart(4, "0")}`;
const ADA = "6f1c2a4e-8b3d-4c5e-9f00-0000000000a1";
const BEA = "6f1c2a4e-8b3d-4c5e-9f00-0000000000b1";

type EmailPort = NonNullable<AppDeps["email"]>;
type Message = Parameters<EmailPort["send"]>[0];

/** What `billing.admin_change_email` answers: the address and the facts, never the reason. */
const facts = {
  email: "ada@admins.test" as string | null,
  by: "bea@admins.test",
  at: "2026-12-28T14:30:00.000Z",
  business: "Key Pro" as string | null,
  what: "business.plan",
  before: { plan: "early_access" } as unknown,
  after: { plan: "solo" } as unknown,
};
type Facts = typeof facts;

/** The column a query names its answer with, whatever the name is. */
const answerOf = (text: string, name: string, value: unknown) => [
  { [text.match(new RegExp(`${name}\\([^)]*\\)(?:::\\w+)?\\s+as\\s+(\\w+)`))?.[1] ?? name]: value },
];

function setup(
  options: {
    /** By admin and change. Null: this person may not open the door any more. */
    factsFor?: (admin: string, changeId: string) => Facts | null;
    send?: EmailPort["send"];
    supportEmail?: string | undefined;
  } = {},
) {
  const sent: Message[] = [];
  const lines: string[] = [];
  const waiting: Record<string, unknown>[] = [];
  const db = createFakeDb((text, params) => {
    if (text.includes("claim_events")) return waiting.splice(0);
    if (text.includes("admin_change_email")) {
      const factsFor = options.factsFor ?? (() => facts);
      const admin = params.includes(BEA) ? BEA : ADA;
      return answerOf(text, "admin_change_email", factsFor(admin, String(params[0])));
    }
    return text.includes("event_failed") ? [{ state: "waiting" }] : [];
  });
  const errorReporter = createFakeErrorReporter();
  const app = createApp({
    logger: createLogger("debug", {}, (line) => void lines.push(line)),
    errorReporter,
    verifyToken: rejectAllTokens,
    db,
    email: {
      send:
        options.send ?? (async (message) => ({ providerMessageId: `fake-${sent.push(message)}` })),
    },
    supportEmail: "supportEmail" in options ? options.supportEmail : SUPPORT,
  });
  /** The outbox delivers one event of each [change, admin]. */
  const deliver = (...events: [changeId: string, adminId: string][]) => {
    events.forEach(([changeId, adminId], n) => {
      waiting.push({
        id: `0193b6a0-7c00-7000-8000-0000000e${String(n).padStart(4, "0")}`,
        business_id: BUSINESS,
        name: "AdminChangeSaved",
        payload: { changeId, adminId },
        occurred_at: facts.at,
        attempts: 1,
      });
    });
    return app.outbox.deliverDue();
  };
  /** The params of each mark the outbox set: event_delivered, event_failed or event_later. */
  const marks = (name: string) =>
    db.calls.filter(({ text }) => text.includes(name)).map(({ params }) => params);
  return { deliver, sent, lines, marks, captured: errorReporter.captured };
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("AdminChangeSaved listener (B681)", () => {
  it("Given a write, when the outbox delivers it, then every admin gets one email with who, when, the business and what it is now, without the reason", async () => {
    const { deliver, sent } = setup({
      factsFor: (admin) => ({
        ...facts,
        email: admin === BEA ? "bea@admins.test" : "ada@admins.test",
      }),
    });

    await deliver([change(1), ADA], [change(1), BEA]);

    expect(sent.map(({ to }) => to)).toEqual(["ada@admins.test", "bea@admins.test"]);
    for (const { subject, text } of sent) {
      const email = `${subject}\n${text}`;
      expect(email).toContain("bea@admins.test");
      expect(email).toContain("2026-12-28");
      expect(email).toContain("14:30");
      expect(email).toContain("Key Pro");
      expect(email).toMatch(/solo/i);
      expect(email).not.toMatch(/reason: /i);
    }
  });

  it("Given the event is delivered again, when the email is sent, then it has the same key", async () => {
    const { deliver, sent } = setup();

    await deliver([change(1), ADA]);
    await deliver([change(1), ADA]);

    const key = `admin-change-${change(1)}-${ADA}`;
    expect(sent.map(({ idempotencyKey }) => idempotencyKey)).toEqual([key, key]);
  });

  it("Given an admin whose row was removed or whose login is banned, when it is delivered, then they get none", async () => {
    const { deliver, sent, marks } = setup({
      factsFor: (admin) => (admin === BEA ? null : facts),
    });

    await deliver([change(1), BEA], [change(1), ADA]);

    expect(sent.map(({ to }) => to)).toEqual(["ada@admins.test"]);
    expect(marks("event_delivered")).toHaveLength(2);
  });

  it("Given an admin with no login email, when it is delivered, then it goes to `SUPPORT_EMAIL`; not set either: no email and one log line with a code", async () => {
    const noEmail = () => ({ ...facts, email: null });
    const withSupport = setup({ factsFor: noEmail });
    const without = setup({ factsFor: noEmail, supportEmail: undefined });

    await withSupport.deliver([change(1), ADA]);
    await without.deliver([change(1), ADA]);

    expect(withSupport.sent.map(({ to }) => to)).toEqual([SUPPORT]);
    expect(without.sent).toEqual([]);
    expect(without.lines.filter((line) => line.includes("support_email_not_set"))).toHaveLength(1);
    expect(without.marks("event_delivered")).toHaveLength(1);
  });

  /** One admin's day: one first email (B852), then the 5 others are used up. */
  const busyDay = Array.from({ length: 6 }, (_, n): [string, string] => [change(n + 1), ADA]);
  const CY = "cy@admins.test";
  /** Changes from 50 on are Cy's, all others Bea's. */
  const byCyFrom50 = (_admin: string, changeId: string) =>
    changeId >= change(50) ? { ...facts, by: CY } : facts;

  it("Given 5 of these emails went out on a UTC day after the first one, when there are more, then each waits for the next day and none is dropped", async () => {
    const { deliver, sent, marks } = setup();
    const more: [string, string][] = [
      [change(12), ADA],
      [change(13), ADA],
    ];
    await deliver(...busyDay);

    await deliver(...more);
    const sentToday = sent.length;
    const waits = marks("event_later").map(([, at]) => String(at));
    vi.setSystemTime(new Date("2026-12-29T00:02:00Z"));
    await deliver(...more);

    expect(sentToday).toBe(6);
    expect(waits).toHaveLength(2);
    for (const at of waits) expect(at).toMatch(/^2026-12-29T00:0/);
    expect(sent.slice(6).map(({ idempotencyKey }) => idempotencyKey)).toEqual([
      `admin-change-${change(12)}-${ADA}`,
      `admin-change-${change(13)}-${ADA}`,
    ]);
  });

  it("Given the 5 of a UTC day are used up, when emails are held back, then the first one is reported once that day, with ids only", async () => {
    const { deliver, lines, captured } = setup();
    const name = "admin_change_emails_full";
    const told = () => lines.filter((line) => line.includes(name));
    await deliver(...busyDay);
    const toldBefore = told().length;

    await deliver([change(12), ADA], [change(13), ADA]);
    await deliver([change(12), ADA]);

    expect(toldBefore).toBe(0);
    expect(told()).toHaveLength(1);
    expect(told()[0]).not.toMatch(/@|Key Pro/);
    expect(captured).toHaveLength(1);
    expect(captured[0]?.context).toEqual({ alert: name, changeId: change(12), adminId: ADA });
  });

  it("Given the 5 of a UTC day are used up by one admin's changes, when another admin saves their first change that day, then every admin gets that email at once, and the second one waits", async () => {
    const { deliver, sent, marks } = setup({ factsFor: byCyFrom50 });
    await deliver(...busyDay);
    const before = sent.length;

    await deliver([change(50), ADA], [change(50), BEA]);
    await deliver([change(51), ADA]);

    expect(sent.slice(before).map(({ idempotencyKey }) => idempotencyKey)).toEqual([
      `admin-change-${change(50)}-${ADA}`,
      `admin-change-${change(50)}-${BEA}`,
    ]);
    expect(marks("event_later")).toHaveLength(1);
  });

  it("Given an admin's first email of the day failed at the provider, when the outbox tries again, then it goes out and is not counted again", async () => {
    let isDown = false;
    const sent: string[] = [];
    const { deliver, marks } = setup({
      factsFor: byCyFrom50,
      send: async ({ idempotencyKey }) => {
        if (isDown)
          throw Object.assign(new Error("Email provider call failed"), {
            name: "EmailSendFailed",
            reason: "unavailable",
          });
        return { providerMessageId: `fake-${sent.push(String(idempotencyKey))}` };
      },
    });
    // 4 of the 5, so one is left to see that the retry doesn't take it.
    await deliver(...busyDay.slice(0, 5));
    isDown = true;
    await deliver([change(50), ADA]);
    isDown = false;

    await deliver([change(50), ADA]);
    await deliver([change(51), ADA]);

    expect(sent.slice(5)).toEqual([50, 51].map((n) => `admin-change-${change(n)}-${ADA}`));
    expect(marks("event_later")).toHaveLength(0);
  });

  it("Given a new UTC day, when an admin saves a change, then it is their first again", async () => {
    const { deliver, sent } = setup({
      factsFor: (admin, id) => ({ ...byCyFrom50(admin, id), at: new Date().toISOString() }),
    });
    await deliver([change(50), ADA]);
    vi.setSystemTime(new Date("2026-12-29T15:00:00Z"));
    await deliver(...busyDay);
    const before = sent.length;

    await deliver([change(51), ADA]);

    expect(before).toBe(7);
    expect(sent).toHaveLength(8);
  });

  it("Given an admin's emails waited since yesterday, when they go out, then the first change that admin saves today is still told at once", async () => {
    const today = "2026-12-29T00:30:00.000Z";
    const { deliver, sent, marks } = setup({
      factsFor: (_admin, id) => ({ ...facts, at: id >= change(50) ? today : facts.at }),
    });
    await deliver(...busyDay);
    vi.setSystemTime(new Date("2026-12-29T00:31:00Z"));
    const waited = [12, 13, 14, 15, 16, 17].map((n): [string, string] => [change(n), ADA]);
    await deliver(...waited);
    const waits = marks("event_later").length;

    await deliver([change(50), ADA]);

    expect(waits).toBe(1);
    expect(sent.at(-1)?.idempotencyKey).toBe(`admin-change-${change(50)}-${ADA}`);
  });

  it("Given the database answers the time with an offset, when the day of a change is read, then it is the UTC day", async () => {
    // Both on 2026-12-28 in UTC; the first reads as the 27th.
    const times = ["2026-12-27T22:00:00-05:00", "2026-12-28T14:30:00+00:00"];
    const { deliver, sent, marks } = setup({
      factsFor: (_admin, id) => ({ ...facts, at: (id === change(1) ? times[0] : times[1]) ?? "" }),
    });

    await deliver(...busyDay, [change(7), ADA]);

    expect(sent).toHaveLength(6);
    expect(marks("event_later")).toHaveLength(1);
  });

  it("Given 5 first emails went out on a UTC day, when one more admin saves their first change, then it needs room in the other 5", async () => {
    // Every change is by another login email, as of a login that keeps changing its own.
    const { deliver, sent, marks } = setup({
      factsFor: (_admin, changeId) => ({ ...facts, by: `${changeId}@admins.test` }),
    });
    const days = Array.from({ length: 11 }, (_, n): [string, string] => [change(n + 1), ADA]);

    await deliver(...days);

    expect(sent).toHaveLength(10);
    expect(marks("event_later")).toHaveLength(1);
  });

  it("Given the emails of a day, when codes, counted and admin change emails are added up, then they fit the provider's 100", () => {
    const changes = FIRST_EMAILS_PER_DAY + OTHER_EMAILS_PER_DAY;

    expect(changes).toBeLessThanOrEqual(EMAIL_SPARE_PER_DAY);
    expect(EMAIL_CODES_PER_DAY + COUNTED_EMAILS_PER_DAY + changes).toBeLessThanOrEqual(100);
  });

  it("Given the provider is down, when it is delivered, then the outbox tries again", async () => {
    const { deliver, marks } = setup({
      send: async () => {
        throw Object.assign(new Error("Email provider call failed"), {
          name: "EmailSendFailed",
          reason: "unavailable",
        });
      },
    });

    await deliver([change(1), ADA]);

    expect(marks("event_failed")).toHaveLength(1);
    expect(marks("event_delivered")).toHaveLength(0);
  });

  it("Given a log line about it, when it is read, then it has ids and no email, name or reason", async () => {
    const good = setup();
    const refused = setup({
      send: async () => {
        throw Object.assign(new Error("Email provider call failed"), {
          name: "EmailSendFailed",
          reason: "rejected",
        });
      },
    });

    await good.deliver([change(1), ADA]);
    await refused.deliver([change(1), ADA]);

    for (const { lines } of [good, refused]) {
      const log = lines.join("\n");
      expect(log).toContain(change(1));
      expect(log).toContain(ADA);
      expect(log).not.toMatch(/@admins\.test|Key Pro/);
    }
  });
});

describe("AdminChangeSaved listener: a change for everyone (B848)", () => {
  it('Given a plan or a switch was changed, when the outbox delivers it, then each admin\'s email says "every business" and what it is now, without the reason, and never the business that carried the event', async () => {
    const solo = (monthLimit: number) => ({
      name: "Solo",
      visible: false,
      price_cents: null,
      features: [{ key: "address_search", on: true, month_limit: monthLimit }],
    });
    const running = { paused: false, day_limit: 2000 };
    const what: Record<string, Pick<Facts, "what" | "before" | "after">> = {
      [change(1)]: { what: "plan.solo", before: solo(500), after: solo(800) },
      [change(2)]: {
        what: "feature.address_search",
        before: running,
        after: { paused: true, day_limit: 2000 },
      },
      [change(3)]: {
        what: "feature.address_search",
        before: running,
        after: { paused: false, day_limit: 3000 },
      },
    };
    const { deliver, sent } = setup({
      factsFor: (admin, changeId) => ({
        ...facts,
        ...what[changeId],
        business: null,
        email: admin === BEA ? "bea@admins.test" : "ada@admins.test",
      }),
    });

    await deliver(
      ...[1, 2, 3].flatMap((n): [string, string][] => [
        [change(n), ADA],
        [change(n), BEA],
      ]),
    );

    const both = ["ada@admins.test", "bea@admins.test"];
    expect(sent.map(({ to }) => to)).toEqual([...both, ...both, ...both]);
    for (const { subject, text } of sent) {
      expect(text).toMatch(/every business/i);
      expect(`${subject}\n${text}`).not.toMatch(/reason: |Key Pro/i);
      expect(`${subject}\n${text}`).not.toContain(BUSINESS);
    }
    const [plan, , paused, , on] = sent;
    expect(plan?.text).toMatch(/the plan solo/i);
    expect(plan?.text).toContain("800");
    expect(plan?.subject).toMatch(/solo/i);
    expect(plan?.subject).not.toContain("800");
    expect(paused?.text).toContain("Address search is paused");
    expect(on?.text).toContain("Address search is on, 3000 a day");
    for (const { subject } of [paused, on].flatMap((message) => message ?? [])) {
      expect(subject).toContain("Address search");
      expect(subject).not.toMatch(/paused|3000/);
    }
  });
});

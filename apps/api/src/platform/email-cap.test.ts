// The daily cap on customer and invite emails (B467), on the memory store. The lines that need a
// shared database are in email-cap.db.test.ts.
// Spec: agent-os/specs/2026-12-23-1045-daily-email-cap
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EmailSendFailed } from "../integrations/email";
import {
  COUNTED_EMAILS_PER_DAY,
  type CountedEmail,
  createEmailCap,
  EMAIL_CODES_PER_DAY,
  EMAIL_SPARE_PER_DAY,
} from "./email-cap";
import { createLogger } from "./logger";
import { createFakeErrorReporter } from "./monitoring";
import { createMemoryRateLimits, type RateLimits } from "./rate-limit";
import { TryLater } from "./try-later";

const NOON = new Date("2026-12-23T12:00:00.000Z");
/** One minute past the next UTC midnight: when a held back email tries again. */
const LATER = new Date("2026-12-24T00:01:00.000Z");
const RESEND_FREE_PER_DAY = 100;

const TOTAL_FULL = { name: "email_total", at: LATER };
const BUSINESS_FULL = { name: "email_per_owner", at: LATER };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOON);
});

afterEach(() => {
  vi.useRealTimers();
});

function setup(
  wrap: (store: RateLimits) => RateLimits = (store) => store,
  ownerOf?: (businessId: string) => Promise<string>,
) {
  const rateLimits = wrap(createMemoryRateLimits({ now: () => Date.now() }));
  const errorReporter = createFakeErrorReporter();
  const lines: string[] = [];
  const logger = createLogger("debug", {}, (line) => lines.push(line));
  const cap = createEmailCap({ rateLimits, logger, errorReporter, ...(ownerOf && { ownerOf }) });
  let emails = 0;
  /** A new email each time: null when it may go out, else what held it back. */
  const take = (kind: CountedEmail["kind"], businessId = "shop-a", key = `email-${emails++}`) =>
    cap.take({ kind, businessId, key });
  /** `count` receipts, each of its own business, so only the total fills. */
  const fill = async (count: number) => {
    for (let n = 0; n < count; n++) expect(await take("receipt", `filler-${emails}`)).toBeNull();
  };
  const alerts = () =>
    errorReporter.captured.map(({ error, context }) => ({
      message: (error as Error).message,
      businessId: context.businessId,
    }));
  return { cap, take, fill, alerts, errorReporter, lines };
}

const LOW_KINDS = ["on_the_way", "review_request", "invite", "feedback"] as const;

describe("the numbers and the count", () => {
  it("Given the numbers, when the code cap, the spare and the counted cap are added, then they are at most Resend's 100 a day", () => {
    const sum = EMAIL_CODES_PER_DAY + EMAIL_SPARE_PER_DAY + COUNTED_EMAILS_PER_DAY;

    expect([EMAIL_CODES_PER_DAY, COUNTED_EMAILS_PER_DAY]).toEqual([50, 40]);
    expect(sum).toBeLessThanOrEqual(RESEND_FREE_PER_DAY);
  });

  it("Given 30 counted emails today over all businesses, when an on the way, review request, invite or feedback email comes, then it is held back, and a receipt or an invoice still goes out", async () => {
    const { take, fill } = setup();
    await fill(29);
    expect(await take("feedback")).toBeNull();

    const low = [];
    for (const kind of LOW_KINDS) low.push(await take(kind));

    expect(low).toEqual(LOW_KINDS.map(() => TOTAL_FULL));
    expect(await take("receipt")).toBeNull();
    expect(await take("invoice")).toBeNull();
  });

  // B333. Spec: agent-os/specs/2026-12-23-1332-estimate-approve-page
  it("Given 30 counted emails today over all businesses, when an estimate is sent, then its email goes out; at 40 it waits until one minute past UTC midnight", async () => {
    const { take, fill } = setup();
    await fill(30);

    const estimates = [];
    for (let n = 0; n < 11; n++) estimates.push(await take("estimate", `shop-${n}`));

    expect(estimates).toEqual([...Array(10).fill(null), TOTAL_FULL]);
  });

  it("Given 40 counted emails today over all businesses, when a receipt comes, then it is held back", async () => {
    const { take, fill } = setup();
    await fill(39);
    const fortieth = await take("invoice");

    const receipt = await take("receipt");

    expect(fortieth).toBeNull();
    expect(receipt).toEqual(TOTAL_FULL);
  });

  it("Given 20 counted emails of one business today, when its review request comes, then it is held back; its receipts go out up to 30", async () => {
    const { take } = setup();
    for (let n = 0; n < 20; n++) expect(await take("on_the_way")).toBeNull();

    const review = await take("review_request");
    const receipts = [];
    for (let n = 0; n < 11; n++) receipts.push(await take("receipt"));

    expect(review).toEqual(BUSINESS_FULL);
    expect(receipts).toEqual([...Array(10).fill(null), BUSINESS_FULL]);
  });

  it("Given a business at its cap, when another business sends, then its email goes out", async () => {
    const { take } = setup();
    for (let n = 0; n < 30; n++) await take("receipt", "shop-a");
    expect(await take("receipt", "shop-a")).toEqual(BUSINESS_FULL);

    const other = await take("receipt", "shop-b");

    expect(other).toBeNull();
  });

  it("Given a held back email, when the counters are read, then it counted nothing on any of them", async () => {
    const { take } = setup();
    for (let n = 0; n < 20; n++) await take("receipt", "shop-a");

    // Held back by the business: the total must not move, nor this email's own mark.
    for (let n = 0; n < 15; n++) {
      expect(await take("invite", "shop-a", "held")).toEqual(BUSINESS_FULL);
    }

    // 20 counted, so exactly 20 more fit; the held email is still not marked as counted.
    const more = [];
    for (let n = 0; n < 21; n++) more.push(await take("receipt", `other-${n}`));
    expect(more).toEqual([...Array(20).fill(null), TOTAL_FULL]);
    expect(await take("invite", "shop-a", "held")).not.toBeNull();
  });

  it("Given a full day, when the clock passes UTC midnight, then the next email goes out, also when the first one of yesterday was minutes before", async () => {
    vi.setSystemTime(new Date("2026-12-23T23:55:00.000Z"));
    const { take, fill } = setup();
    await fill(40);
    vi.setSystemTime(new Date("2026-12-23T23:59:59.999Z"));
    expect(await take("receipt")).toEqual(TOTAL_FULL);

    vi.setSystemTime(new Date("2026-12-24T00:00:00.000Z"));

    expect(await take("receipt")).toBeNull();
  });

  it("Given an email counted today, when it is tried again today, then it counts nothing and is sent, also when the cap is full by now", async () => {
    const { take, fill } = setup();
    expect(await take("receipt", "shop-a", "receipt-1")).toBeNull();

    for (let n = 0; n < 5; n++) expect(await take("receipt", "shop-a", "receipt-1")).toBeNull();

    // The five tries counted nothing: 39 more fit, not 34.
    await fill(39);
    expect(await take("receipt")).toEqual(TOTAL_FULL);
    expect(await take("receipt", "shop-a", "receipt-1")).toBeNull();
  });

  it("Given an email counted yesterday that did not go out, when it is tried today, then it counts once today", async () => {
    const { take, fill } = setup();
    await take("receipt", "shop-a", "receipt-1");
    vi.setSystemTime(LATER);

    const tries = [
      await take("receipt", "shop-a", "receipt-1"),
      await take("receipt", "shop-a", "receipt-1"),
    ];

    expect(tries).toEqual([null, null]);
    await fill(39);
    expect(await take("receipt")).toMatchObject({ name: "email_total" });
  });
});

describe("alerts", () => {
  it("Given 23 counted emails today, when the 24th and 25th are counted, then `email_daily_cap_near` is reported once", async () => {
    const { fill, alerts } = setup();
    await fill(23);
    const before = alerts();

    await fill(1);
    const at24 = alerts();
    await fill(1);

    expect(before).toEqual([]);
    expect(at24.map((alert) => alert.message)).toEqual(["email_daily_cap_near"]);
    expect(alerts()).toEqual(at24);
  });

  it("Given a full business, when several of its emails are held back, then `email_business_cap_reached` is reported once that day with its id", async () => {
    const { take, alerts } = setup();
    for (let n = 0; n < 20; n++) await take("on_the_way", "shop-a");

    for (let n = 0; n < 3; n++) await take("on_the_way", "shop-a");

    expect(alerts()).toEqual([{ message: "email_business_cap_reached", businessId: "shop-a" }]);
  });

  it("Given a full total or business yesterday, when it is full again today, then the alerts are reported again", async () => {
    const { take, fill, alerts } = setup();
    const fullDay = async () => {
      await fill(40);
      await take("receipt");
      await take("receipt");
    };
    await fullDay();
    vi.setSystemTime(LATER);

    await fullDay();

    // B526 adds the last one: here it is a receipt that waits.
    const day = ["email_daily_cap_near", "email_daily_cap_reached", "email_receipts_cap_reached"];
    expect(alerts().map((alert) => alert.message)).toEqual([...day, ...day]);
  });

  it("Given an alert or a log line of the cap, when it is read, then it has no address, name or text", async () => {
    const { take, fill, errorReporter, lines } = setup();
    const key = "receipt-for-maria@example.com";
    for (let n = 0; n < 21; n++) await take("on_the_way", "shop-a", n === 0 ? key : undefined);
    await fill(20);
    await take("receipt", "shop-b", `${key}-2`);

    const reported = errorReporter.captured.map(({ error, context }) => [String(error), context]);
    const names = errorReporter.captured.map(({ error }) => (error as Error).message);
    expect(names.sort()).toEqual([
      "email_business_cap_reached",
      "email_daily_cap_near",
      "email_daily_cap_reached",
      "email_receipts_cap_reached",
    ]);
    // Each alert is in the log too, so it is found without Sentry.
    for (const name of names) expect(lines.join("\n")).toContain(name);
    expect(JSON.stringify([reported, lines])).not.toMatch(/maria|@|example\.com/);
  });

  it("Given the alert's own count fails, when an email was counted, then the email still goes out", async () => {
    // Only the count itself works: every counter of the alerts is down.
    const counts = new Set(["email_once", "email_per_owner", "email_total"]);
    let failed = 0;
    const { take } = setup((store) => ({
      take: async (checks, query) => {
        if (checks.every((check) => counts.has(check.name))) return store.take(checks, query);
        failed += 1;
        throw new Error("db down");
      },
    }));

    const answers = [];
    for (let n = 0; n < 41; n++) answers.push(await take("receipt", `shop-${n}`));

    expect(answers).toEqual([...Array(40).fill(null), TOTAL_FULL]);
    expect(failed).toBeGreaterThan(0);
  });
});

// B526. Spec: agent-os/specs/2026-12-24-0430-email-cap-fair
const OWNER_FULL = { name: "email_per_owner", at: LATER };
/** shop-a and shop-b are one person's, every other business is its own. */
const OLIVE = "owner-olive";
const ownerOf = async (businessId: string) =>
  businessId === "shop-a" || businessId === "shop-b" ? OLIVE : businessId;
const ownedByOlive = () => setup(undefined, ownerOf);

/** A memory store that keeps the checks of every take that counted. */
function spied() {
  const counted: { name: string; limit: number }[] = [];
  const wrap = (store: RateLimits): RateLimits => ({
    take: async (checks, query) => {
      const full = await store.take(checks, query);
      if (!full) counted.push(...checks.map(({ name, limit }) => ({ name, limit })));
      return full;
    },
  });
  const totals = () => counted.filter((check) => check.name === "email_total");
  return { wrap, totals };
}

/** An email port that always fails this way. */
const failing = (error: unknown) => ({
  send: async (_message: { to: string; subject: string; text: string }) => {
    throw error;
  },
});
const mail = { to: "maria@example.com", subject: "Your receipt", text: "Thanks Maria" };
const quotaUsedUp = () => new EmailSendFailed("quota", 429);
const named = (alerts: { message: string }[], name: string) =>
  alerts.filter((alert) => alert.message === name);

describe("a cap per owner", () => {
  it("Given an owner of two businesses with 30 counted emails today over both, when either sends a receipt, then it is held back", async () => {
    const { take } = ownedByOlive();
    for (let n = 0; n < 15; n++) {
      expect(await take("receipt", "shop-a")).toBeNull();
      expect(await take("receipt", "shop-b")).toBeNull();
    }

    const held = [await take("receipt", "shop-a"), await take("receipt", "shop-b")];

    expect(held).toEqual([OWNER_FULL, OWNER_FULL]);
  });

  it("Given an owner of two businesses with 20 counted emails today over both, when either sends a review request, then it is held back, and a receipt still goes out", async () => {
    const { take } = ownedByOlive();
    for (let n = 0; n < 10; n++) {
      expect(await take("on_the_way", "shop-a")).toBeNull();
      expect(await take("on_the_way", "shop-b")).toBeNull();
    }

    const reviews = [
      await take("review_request", "shop-a"),
      await take("review_request", "shop-b"),
    ];
    const receipt = await take("receipt", "shop-b");

    expect(reviews).toEqual([OWNER_FULL, OWNER_FULL]);
    expect(receipt).toBeNull();
  });

  it("Given an owner at their cap, when another owner's business sends a receipt, then it goes out", async () => {
    const { take } = ownedByOlive();
    for (let n = 0; n < 30; n++) await take("receipt", "shop-a");
    expect(await take("receipt", "shop-b")).toEqual(OWNER_FULL);

    const other = await take("receipt", "shop-c");

    expect(other).toBeNull();
  });

  it("Given an owner at their cap, when emails of both businesses are held back, then `email_business_cap_reached` is reported once that day, with the business that met it first and no owner id", async () => {
    const { take, alerts, errorReporter, lines } = ownedByOlive();
    for (let n = 0; n < 20; n++) await take("on_the_way", "shop-a");

    for (const shop of ["shop-b", "shop-a", "shop-b"]) await take("on_the_way", shop);

    expect(alerts()).toEqual([{ message: "email_business_cap_reached", businessId: "shop-b" }]);
    const reported = errorReporter.captured.map(({ context }) => context);
    expect(JSON.stringify([reported, lines])).not.toContain(OLIVE);
  });

  it("Given no database, when a business sends, then it is its own owner and has a count of its own", async () => {
    const { take } = setup();
    for (let n = 0; n < 30; n++) expect(await take("receipt", "shop-a")).toBeNull();

    const own = await take("receipt", "shop-a");
    const other = await take("receipt", "shop-b");

    expect(own).toEqual(OWNER_FULL);
    expect(other).toBeNull();
  });
});

describe("the change notice", () => {
  it("Given the numbers, when the code cap and the most that the total can count are added, then they are at most Resend's 100 a day", async () => {
    const store = spied();
    const { cap } = setup(store.wrap);

    await cap.countNotice("email_changed");

    const most = store.totals().map((check) => check.limit);
    expect(most).toEqual([COUNTED_EMAILS_PER_DAY + EMAIL_SPARE_PER_DAY]);
    expect(EMAIL_CODES_PER_DAY + (most[0] ?? 0)).toBeLessThanOrEqual(RESEND_FREE_PER_DAY);
  });

  it("Given 40 counted emails today, when a notice is sent, then it goes out and counts, and a receipt is still held back", async () => {
    const store = spied();
    const { cap, take, fill } = setup(store.wrap);
    await fill(40);

    await expect(cap.countNotice("email_changed")).resolves.toBeUndefined();

    expect(store.totals()).toHaveLength(41);
    expect(await take("receipt")).toEqual(TOTAL_FULL);
  });

  it("Given 50 counted today, when a notice is sent, then it goes out too, and `email_daily_cap_reached` is reported once", async () => {
    const { cap, fill, alerts } = setup();
    await fill(40);
    for (let n = 0; n < 10; n++) await cap.countNotice("email_changed");
    const atFifty = named(alerts(), "email_daily_cap_reached");

    await expect(cap.countNotice("email_changed")).resolves.toBeUndefined();
    await expect(cap.countNotice("email_changed")).resolves.toBeUndefined();

    expect(atFifty).toEqual([]);
    expect(named(alerts(), "email_daily_cap_reached")).toHaveLength(1);
  });

  // B848. Spec: agent-os/specs/2026-12-25-2350-paid-features/b848.md
  it("Given a notice with its email's key, when it is counted again after a retry, then it is one email of the day", async () => {
    const { cap, fill, alerts } = setup();
    await fill(40);
    for (let n = 0; n < 11; n++) await cap.countNotice("paid_feature_full", "key-1");
    for (let n = 2; n <= 10; n++) await cap.countNotice("paid_feature_full", `key-${n}`);
    const atFifty = named(alerts(), "email_daily_cap_reached");

    await cap.countNotice("paid_feature_full", "key-11");

    expect(atFifty).toEqual([]);
    expect(named(alerts(), "email_daily_cap_reached")).toHaveLength(1);
  });

  // B679. Spec: agent-os/specs/2026-12-25-2350-paid-features/b679.md
  it.each(["email_changed", "paid_feature_full"] as const)(
    "Given a %s notice, when the day is full or it can't be counted, then the alert and the log line name that kind",
    async (kind) => {
      const full = setup();
      await full.fill(40);
      for (let n = 0; n < 11; n++) await full.cap.countNotice(kind);
      const broken = setup(() => ({
        take: async () => {
          throw new Error("db down");
        },
      }));

      await broken.cap.countNotice(kind);

      const alert = full.errorReporter.captured.find(
        ({ context }) => context.alert === "email_daily_cap_reached",
      );
      expect(alert?.context.kind).toBe(kind);
      expect(JSON.parse(broken.lines[0] ?? "{}")).toMatchObject({
        message: "email notice not counted",
        kind,
      });
    },
  );
});

describe("Resend's quota through the wrapped port", () => {
  it("Given any other failure of the provider, when a wrapped email is sent, then the same error comes out", async () => {
    const { cap } = setup();
    const errors = [
      new EmailSendFailed("rejected", 422),
      new EmailSendFailed("not_allowed", 403),
      new EmailSendFailed("unavailable", 503),
      new Error("socket hang up"),
    ];

    const out = [];
    for (const error of errors)
      out.push(
        await cap
          .waitOnQuota(failing(error))
          .send(mail)
          .catch((thrown: unknown) => thrown),
      );

    out.forEach((thrown, n) => {
      expect(thrown).toBe(errors[n]);
    });
  });
});

describe("the new alerts", () => {
  it("Given only an on the way, review request, invite or feedback email held back, when the alerts are read, then `email_receipts_cap_reached` is not there", async () => {
    const { take, fill, alerts } = setup();
    await fill(30);
    for (const kind of LOW_KINDS) expect(await take(kind)).toEqual(TOTAL_FULL);
    const low = named(alerts(), "email_receipts_cap_reached");

    // The alert is there for a paper, so the empty list above means something.
    await fill(10);
    await take("receipt");

    expect(low).toEqual([]);
    expect(named(alerts(), "email_receipts_cap_reached")).toHaveLength(1);
  });

  it("Given Resend's quota answers for several emails, when the alerts are read, then `email_provider_quota_reached` is reported once that day", async () => {
    const { cap, alerts } = setup();
    const port = cap.waitOnQuota(failing(quotaUsedUp()));

    const answers = [];
    for (let n = 0; n < 3; n++) answers.push(await port.send(mail).catch((e: unknown) => e));

    for (const answer of answers) expect(answer).toBeInstanceOf(TryLater);
    expect(answers.map((answer) => (answer as TryLater).at)).toEqual([LATER, LATER, LATER]);
    expect(alerts().map((alert) => alert.message)).toEqual(["email_provider_quota_reached"]);
  });

  it("Given an alert that fails, when an email is held back, then it waits as usual", async () => {
    // Only the count itself works: every counter of the alerts is down.
    const counts = new Set(["email_once", "email_per_owner", "email_total"]);
    let failed = 0;
    const { cap, take, fill } = setup((store) => ({
      take: async (checks, query) => {
        if (checks.every((check) => counts.has(check.name))) return store.take(checks, query);
        failed += 1;
        throw new Error("db down");
      },
    }));
    await fill(40);
    const before = failed;

    const receipt = await take("receipt");
    const quota = await cap
      .waitOnQuota(failing(quotaUsedUp()))
      .send(mail)
      .catch((e: unknown) => e);

    expect(receipt).toEqual(TOTAL_FULL);
    expect(quota).toBeInstanceOf(TryLater);
    expect(failed).toBeGreaterThanOrEqual(before + 2);
  });

  it("Given the new alerts, when they are read, then they have no address, name, owner id or text", async () => {
    const { cap, take, fill, errorReporter, lines } = ownedByOlive();
    for (let n = 0; n < 30; n++) await take("receipt", "shop-a");
    await take("receipt", "shop-b", "receipt-for-maria@example.com");
    await cap
      .waitOnQuota(failing(quotaUsedUp()))
      .send(mail)
      .catch(() => undefined);
    await fill(10);

    const facts = (name: string) =>
      errorReporter.captured
        .filter(({ error }) => (error as Error).message === name)
        .map(({ context }) => context);

    expect(facts("email_receipts_cap_reached")).toEqual([
      { alert: "email_receipts_cap_reached", kind: "receipt", heldBy: "owner", cap: 30 },
    ]);
    expect(facts("email_provider_quota_reached")).toEqual([
      { alert: "email_provider_quota_reached" },
    ]);
    const newLines = lines.filter((line) =>
      /email_(receipts_cap|provider_quota)_reached/.test(line),
    );
    expect(newLines).toHaveLength(2);
    expect(newLines.join("\n")).not.toMatch(/maria|@|example\.com|Thanks|owner-olive|shop-/i);
  });
});

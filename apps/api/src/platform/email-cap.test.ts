// The daily cap on customer and invite emails (B467), on the memory store. The lines that need a
// shared database are in email-cap.db.test.ts.
// Spec: agent-os/specs/2026-12-23-1045-daily-email-cap
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

const NOON = new Date("2026-12-23T12:00:00.000Z");
/** One minute past the next UTC midnight: when a held back email tries again. */
const LATER = new Date("2026-12-24T00:01:00.000Z");
const RESEND_FREE_PER_DAY = 100;

const TOTAL_FULL = { name: "email_total", at: LATER };
const BUSINESS_FULL = { name: "email_per_business", at: LATER };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOON);
});

afterEach(() => {
  vi.useRealTimers();
});

function setup(wrap: (store: RateLimits) => RateLimits = (store) => store) {
  const rateLimits = wrap(createMemoryRateLimits({ now: () => Date.now() }));
  const errorReporter = createFakeErrorReporter();
  const lines: string[] = [];
  const logger = createLogger("debug", {}, (line) => lines.push(line));
  const cap = createEmailCap({ rateLimits, logger, errorReporter });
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

    const day = ["email_daily_cap_near", "email_daily_cap_reached"];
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
    ]);
    // Each alert is in the log too, so it is found without Sentry.
    for (const name of names) expect(lines.join("\n")).toContain(name);
    expect(JSON.stringify([reported, lines])).not.toMatch(/maria|@|example\.com/);
  });

  it("Given the alert's own count fails, when an email was counted, then the email still goes out", async () => {
    // Only the count itself works: every counter of the alerts is down.
    const counts = new Set(["email_once", "email_per_business", "email_total"]);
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

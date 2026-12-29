// B333 acceptance "The page (GET)" and "The answer (POST)" through createApp().request(), on a fake
// database that answers messaging.estimate_page and jobs.decide_estimate like the real ones
// (supabase/tests/estimate_approve_page.sql). The real send, page and decision together are in
// estimate.page.db.test.ts.
// Spec: agent-os/specs/2026-12-23-1332-estimate-approve-page, and for the address in the link (B533)
// agent-os/specs/2026-12-23-2046-estimate-link-email

import postgres from "postgres";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeLogoReader } from "../../../../integrations/storage";
import { createFakeDb } from "../../../../platform/db";
import { rejectAllTokens } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { makeLogoToken } from "../../../files";
import { makeEstimateToken, makeReceiptToken, makeUnsubscribeToken } from "../../index";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const ESTIMATE = "0193b6a0-7c00-7000-8000-0000000000e1";
const LOGO = "0193b6a0-7c00-7000-8000-0000000000d1";
const SECRET = "test-email-link-secret-0123456789abcdef";
const OTHER_SECRET = "other-email-link-secret-0123456789abcdef";

type Answer = Record<string, unknown>;

const business = {
  name: "Bright Home Services",
  phone: "+15125550100",
  city: "Austin",
  region: "TX",
};

/** The design's estimate, open: 03:00 UTC on Jan 22 is Jan 21 in Chicago. */
const found = (change: Answer = {}): Answer => ({
  outcome: "found",
  business,
  logoId: null,
  timeZone: "America/Chicago",
  number: 1007,
  customerName: "Sarah Miller",
  title: "Smart lock install",
  status: "sent",
  validUntil: "2027-01-22T03:00:00+00:00",
  decidedAt: null,
  lines: [
    { text: "Rekey cylinder", quantity: 2, unitCents: 4500, totalCents: 9000 },
    { text: "Smart lock (Schlage Encode)", quantity: 1, unitCents: 24_900, totalCents: 24_900 },
    { text: "Install labor", quantity: 1, unitCents: 9500, totalCents: 9500 },
  ],
  taxBasisPoints: 825,
  taxCents: 3581,
  totalCents: 46_981,
  note: "Price good for 30 days.\nOld locks taken away.",
  ...change,
});
/** Decided at 03:00 UTC on Dec 24, which is Dec 23 in Chicago. */
const decided = (status: "approved" | "declined") =>
  found({ status, decidedAt: "2026-12-24T03:00:00+00:00" });
/** Expired, replaced, its job closed, or decided over 30 days ago. */
const closed: Answer = { outcome: "closed", business, logoId: null };
const notFound: Answer = { outcome: "not_found" };

/** What jobs.decide_estimate answers. */
const decideAnswer = (outcome: string, decision: "approved" | "declined") =>
  outcome === "decided"
    ? { outcome, estimate_id: ESTIMATE, decision, decided_at: "2026-12-24T03:00:00+00:00" }
    : { outcome };

function setup({
  page = found(),
  /** What the page answers once decide_estimate ran; not set: the decision, when it was saved. */
  after,
  decide = "decided",
  dbDown = false,
  failOnDecide,
}: {
  page?: Answer;
  after?: Answer;
  decide?: string;
  dbDown?: boolean;
  /** What the database throws at the decision. */
  failOnDecide?: Error;
} = {}) {
  let now = page;
  const db = createFakeDb((text, params) => {
    if (text.includes("estimate_page")) {
      const own = params[0] === BUSINESS && params[1] === ESTIMATE;
      return [{ answer: own ? now : notFound }];
    }
    if (text.includes("decide_estimate")) {
      if (failOnDecide) throw failOnDecide;
      const decision = params[2] as "approved" | "declined";
      now = after ?? (decide === "decided" ? decided(decision) : now);
      return [{ answer: decideAnswer(decide, decision) }];
    }
    return [];
  });
  const lines: string[] = [];
  const errorReporter = createFakeErrorReporter();
  const app = createApp({
    logger: createLogger("debug", {}, (line) => lines.push(line)),
    errorReporter,
    verifyToken: rejectAllTokens,
    ...(dbDown ? {} : { db }),
    emailLinks: { secret: SECRET, publicApiUrl: "https://api.example.com" },
    logoReader: createFakeLogoReader(),
  });
  const callsOf = (name: string) =>
    db.calls
      .filter((call) => call.text.includes(name))
      .map((call) => [call.userId, ...call.params]);
  return {
    app,
    db,
    lines,
    captured: errorReporter.captured,
    decisions: () => callsOf("decide_estimate"),
    reads: () => callsOf("estimate_page"),
  };
}
type App = ReturnType<typeof setup>["app"];

/** The connection closes at the decision's commit. */
const connectionLost = () =>
  Object.assign(new Error("write CONNECTION_CLOSED"), { code: "CONNECTION_CLOSED" });

const goodToken = () => makeEstimateToken(SECRET, BUSINESS, ESTIMATE);
/** The hash of an address, as the link of B533 carries it. */
const INBOX = "5e".repeat(32);

/** The page's words, tags stripped, so a test reads what a person sees. */
const shownText = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&times;", "×")
    .replaceAll("&middot;", "·")
    .replaceAll("&#39;", "'")
    .replace(/\s+/g, " ");

async function readPage(response: Response) {
  const html = await response.text();
  return { status: response.status, headers: response.headers, html, shown: shownText(html) };
}
const open = async (app: App, token = goodToken()) => readPage(await app.request(`/e/${token}`));

const FORM = "application/x-www-form-urlencoded";
const post = async (app: App, body: string, { token = goodToken(), type = FORM } = {}) =>
  readPage(
    await app.request(`/e/${token}`, { method: "POST", headers: { "content-type": type }, body }),
  );
const press = (app: App, decision: string) => post(app, `decision=${decision}`);

const hasButtons = (html: string) => /<button\b/i.test(html);
const LINK_BAD = "This link does not work";

describe("estimate page: open", () => {
  it("Given an open estimate, when its link is opened, then it answers 200 with the business's name, phone and city, \"Estimate E-1007 for Sarah Miller\", the total, job type, until when the price is good in the business's time zone, each line with quantity, price and total, the tax with its rate, the note, and the two answers", async () => {
    const { app, reads } = setup();

    const { status, html, shown } = await open(app);

    expect(status).toBe(200);
    expect(html).not.toMatch(/#155EEF|#1D63ED|#E8F0FF/i);
    // null: a link with no address in it.
    expect(reads()).toEqual([["system", BUSINESS, ESTIMATE, null]]);
    for (const words of [
      "BH",
      "Bright Home Services",
      "512-555-0100 · Austin, TX",
      "Estimate E-1007 for Sarah Miller",
      "$469.81",
      "Smart lock install",
      "This price is good until Jan 21.",
      "Rekey cylinder",
      "2 × $45.00",
      "$90.00",
      "Smart lock (Schlage Encode)",
      "1 × $249.00",
      "Install labor",
      "1 × $95.00",
      "Tax 8.25%",
      "$35.81",
      "Total",
      "Price good for 30 days.",
      "Old locks taken away.",
      "Yes, do it",
      "No, thank you",
      "By saying yes you agree to this price. Bright Home Services will contact you to book a time. Sent with",
    ]) {
      expect(shown).toContain(words);
    }
    const buttons = [...html.matchAll(/<button\b[^>]*>/gi)].map(([tag]) => tag);
    expect(
      buttons.map((tag) => /name="decision"/.test(tag) && /value="(\w+)"/.exec(tag)?.[1]),
    ).toEqual(["approved", "declined"]);
    expect(html).toMatch(/<form\b[^>]*method="post"/i);
  });

  it("Given a customer with no name, a business with no phone or no city, when the page shows, then that part is left out and the rest shows", async () => {
    const bare = { name: "Bright Home Services", phone: null, city: null, region: null };
    const { app } = setup({ page: found({ customerName: null, business: bare }) });

    const { status, shown } = await open(app);

    expect(status).toBe(200);
    expect(shown).toContain("Estimate E-1007");
    expect(shown).not.toMatch(/null|undefined|E-1007 for/);
  });

  it("Given tax 0 or no note, when the page shows, then that row is not there", async () => {
    const { app } = setup({ page: found({ taxBasisPoints: 0, taxCents: 0, note: null }) });

    const { status, shown } = await open(app);

    expect(status).toBe(200);
    expect(shown).toContain("Total");
    expect(shown).not.toMatch(/\bTax\b|\$0\.00|null|“|”/);
  });

  it("Given a name, job type, line or note with HTML in it, when the page is made, then it is escaped", async () => {
    const { app } = setup({
      page: found({
        business: { ...business, name: "Locks <b>&</b> Keys" },
        customerName: "Ana <script>x</script>",
        title: "Lock<u>out</u>",
        lines: [{ text: "Key <i>x</i>", quantity: 1, unitCents: 100, totalCents: 100 }],
        note: "<em>Hi</em>",
      }),
    });

    const { status, html } = await open(app);

    expect(status).toBe(200);
    for (const raw of ["<b>", "<script", "<u>", "<i>", "<em>"]) expect(html).not.toContain(raw);
    for (const kept of ["&lt;b&gt;&amp;", "Lock&lt;u&gt;out", "Key &lt;i&gt;x", "&lt;em&gt;Hi"]) {
      expect(html).toContain(kept);
    }
  });

  it("Given a business with a logo, when the page shows, then the logo takes the initials' place and only its origins are in `img-src`", async () => {
    const { app } = setup({ page: found({ logoId: LOGO }) });

    const { status, html, shown, headers } = await open(app);

    expect(status).toBe(200);
    const link = `https://api.example.com/logo/${makeLogoToken(SECRET, BUSINESS, LOGO)}`;
    expect(html).toContain(`src="${link}"`);
    expect(shown).not.toMatch(/\bBH\b/);
    const csp = headers.get("content-security-policy") ?? "";
    const images = /img-src ([^;]+)/.exec(csp)?.[1]?.split(" ") ?? [];
    expect(images).toContain("https://api.example.com");
    expect(images.length).toBeLessThanOrEqual(2);
    for (const source of images) expect(source).toMatch(/^https:\/\/[a-z0-9.-]+(:\d+)?$/);
    const bare = await open(setup().app);
    expect(bare.headers.get("content-security-policy")).not.toContain("img-src");
  });

  it("Given an open estimate, when its link is opened many times, then nothing is decided", async () => {
    const { app, decisions, reads } = setup();

    for (let n = 0; n < 3; n++) expect((await open(app)).status).toBe(200);

    expect(reads()).toHaveLength(3);
    expect(decisions()).toEqual([]);
  });
});

describe("estimate page: decided, closed or not ours", () => {
  it.each([
    ["approved", "Estimate approved"],
    ["declined", "Estimate declined"],
  ] as const)(
    "Given an approved or declined estimate (%s), by link or by hand, when its link is opened, then it shows the answer with its day, the lines and total, and no buttons",
    async (status, words) => {
      const { app } = setup({ page: decided(status) });

      const page = await open(app);

      expect(page.status).toBe(200);
      expect(page.shown).toContain(words);
      expect(page.shown).toContain("Dec 23");
      expect(page.shown.includes("Thank you, Sarah")).toBe(status === "approved");
      expect(page.shown).toContain("Rekey cylinder");
      expect(page.shown).toContain("$469.81");
      expect(hasButtons(page.html)).toBe(false);
      expect(page.html).not.toMatch(/<form\b/i);
      const changedMind = "Changed your mind? Call 512-555-0100";
      expect(page.shown.includes(changedMind)).toBe(status === "declined");
    },
  );

  it("Given an approved estimate of a customer with no name, when its link is opened, then it says only Thank you (B918)", async () => {
    const { app } = setup({ page: { ...decided("approved"), customerName: null } });

    expect((await open(app)).shown).toMatch(/Thank you\s+Estimate approved/);
  });

  it("Given an estimate that expired, was replaced, whose job was done or canceled while it was open, or that was decided over 30 days ago, when its link is opened, then it answers 410 with the business's name and phone, and no price, line, note or customer name", async () => {
    // More than the page may show: it must show none of it.
    const { app } = setup({ page: { ...found(), ...closed } });

    const { status, html, shown } = await open(app);

    expect(status).toBe(410);
    expect(shown).toContain("Bright Home Services");
    expect(shown).toContain("512-555-0100");
    for (const hidden of ["$", "Rekey", "Price good", "Sarah", "E-1007", "Smart lock"]) {
      expect(shown, hidden).not.toContain(hidden);
    }
    expect(hasButtons(html)).toBe(false);
  });

  it("Given a changed token, a receipt or unsubscribe token, or one of a draft, a deleted estimate or job, a removed business or an erased customer, when it is opened, then it answers the same 404 page", async () => {
    const good = goodToken();
    const at = Math.floor(good.length / 2);
    const bad = [
      `${good.slice(0, at)}${good[at] === "A" ? "B" : "A"}${good.slice(at + 1)}`,
      makeEstimateToken(OTHER_SECRET, BUSINESS, ESTIMATE),
      makeReceiptToken(SECRET, BUSINESS, ESTIMATE),
      makeUnsubscribeToken(SECRET, BUSINESS, "sarah@example.com"),
    ];
    const { app, db } = setup();

    const pages = [];
    for (const token of bad) pages.push(await open(app, token));
    const callsForBad = db.calls.length;
    // The database's one answer for a draft, a deletion, a removed business and an erased customer.
    const gone = await open(setup({ page: notFound }).app);
    const elsewhere = await open(app, makeEstimateToken(SECRET, OTHER_BUSINESS, ESTIMATE));

    expect(callsForBad).toBe(0);
    for (const page of [...pages, gone, elsewhere]) {
      expect(page.status).toBe(404);
      expect(page.html).toContain(LINK_BAD);
      expect(page.html).toBe(gone.html);
    }
  });

  it("Given a token that is not well formed, when it is opened, then it answers 404 with no database call", async () => {
    const { app, db } = setup();

    const pages = [
      await open(app, "v1.not-a-real-token"),
      await open(app, "nope"),
      await post(app, "decision=approved", { token: "nope" }),
    ];

    for (const { status, html } of pages) {
      expect(status).toBe(404);
      expect(html).toContain(LINK_BAD);
    }
    expect(db.calls).toEqual([]);
  });

  // B742. Spec: agent-os/specs/2026-12-26-1810-unreadable-answers
  it.each([
    ["opened", { page: found({ totalCents: "a lot" }) }, (app: App) => open(app)],
    ["answered", { page: found({ totalCents: "a lot" }) }, (app: App) => press(app, "approved")],
    ["answered, and the decision", { decide: "maybe" }, (app: App) => press(app, "approved")],
  ])(
    "Given the estimate page (%s), when the database answers something its repo can't read, then it answers 500 and it is reported once",
    async (_how, world, send) => {
      const { app, captured } = setup(world);

      const { status, html } = await send(app);

      expect(status).toBe(500);
      expect(JSON.parse(html).error.code).toBe("internal_error");
      expect(captured).toHaveLength(1);
    },
  );

  it("Given the database is down, when the page is opened or answered, then it answers a 503 page: opened, that nothing changed; answered, to open the link again to see if the answer was saved", async () => {
    const { app } = setup({ dbDown: true });

    const pages = [await open(app), await press(app, "approved")];

    for (const { status, shown, headers } of pages) {
      expect(status).toBe(503);
      expect(headers.get("content-type")).toMatch(/^text\/html/);
      expect(shown).toContain("Try again in a minute");
    }
    expect(pages[0]?.shown).toContain("Nothing changed.");
    expect(pages[1]?.shown).toContain("Open the link again to see if your answer was saved.");
    expect(pages[1]?.shown).not.toMatch(/nothing (was |has )?changed/i);
  });

  it("Given the connection is lost while an answer is saved, when Approve is pressed, then it answers the same 503 page, and the log has the error and not the token", async () => {
    const { app, lines } = setup({ failOnDecide: connectionLost() });

    const page = await press(app, "approved");

    expect(page.status).toBe(503);
    expect(page.shown).toContain("Open the link again to see if your answer was saved.");
    expect(lines.join()).toContain("CONNECTION_CLOSED");
    expect(lines.join()).not.toContain(goodToken());
  });

  it.each([
    ["the connection is lost", connectionLost()],
    ["the database is too slow", new postgres.PostgresError({ code: "57014", message: "timeout" })],
  ])(
    "Given %s, when Approve is pressed, then the error is logged once and reported once with the request and the route pattern, never the token",
    async (_why, failOnDecide) => {
      const { app, lines, captured } = setup({ failOnDecide });

      const page = await press(app, "approved");

      expect(page.status).toBe(503);
      const requestId = page.headers.get("x-request-id");
      expect(requestId).toBeTruthy();
      expect(captured).toEqual([
        { error: failOnDecide, context: { requestId, route: "/e/:token" } },
      ]);
      const errors = lines.filter((line) => JSON.parse(line).severity === "ERROR");
      expect(errors).toHaveLength(1);
      expect(JSON.parse(errors[0] as string)).toMatchObject({ requestId, route: "/e/:token" });
      expect(lines.join() + JSON.stringify(captured)).not.toContain(goodToken());
    },
  );

  it("Given any answer of the page, when its headers are read, then it has no-store, no-referrer, noindex, no script, no framing and `form-action 'self'`, and no log line holds the token, a name or an address", async () => {
    const token = goodToken();
    const worlds = [
      setup(),
      setup({ page: decided("approved") }),
      setup({ page: closed }),
      setup({ page: notFound }),
      setup({ dbDown: true }),
    ];

    const pages = [];
    for (const { app } of worlds) pages.push(await open(app), await press(app, "declined"));
    const { app } = worlds[0] as (typeof worlds)[number];
    pages.push(await post(app, "decision=maybe"), await post(app, "x".repeat(2000)));

    expect(pages.map((page) => page.status)).toEqual([
      200, 200, 200, 409, 410, 410, 404, 404, 503, 503, 400, 413,
    ]);
    for (const { headers, html, status } of pages) {
      const csp = headers.get("content-security-policy") ?? "";
      expect(headers.get("content-type"), `${status}`).toBe("text/html; charset=utf-8");
      expect(headers.get("cache-control")).toBe("no-store");
      expect(headers.get("referrer-policy")).toBe("no-referrer");
      expect(headers.get("x-robots-tag")).toBe("noindex");
      expect(csp).toContain("default-src 'none'");
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).toContain("form-action 'self'");
      expect(csp).not.toMatch(/script-src/);
      expect(html).not.toMatch(/<script\b/i);
    }
    const written = worlds.flatMap(({ lines }) => lines).join("\n");
    expect(written).toContain("/e/:token");
    for (const secret of [token, token.slice(3, 23), "Sarah", "Bright Home", "Austin"]) {
      expect(written, secret).not.toContain(secret);
    }
  });
});

describe("estimate page: the answer", () => {
  it.each([
    ["Approve", "approved", "Estimate approved"],
    ["Decline", "declined", "Estimate declined"],
  ])(
    "Given an open estimate, when %s is pressed, then the version is decided once with no caller, and it answers 200 with the answer (%s)",
    async (_button, decision, words) => {
      const { app, decisions } = setup();

      const { status, html, shown } = await press(app, decision);

      expect(status).toBe(200);
      expect(decisions()).toEqual([["system", BUSINESS, ESTIMATE, decision, null]]);
      expect(shown).toContain(words);
      expect(hasButtons(html)).toBe(false);
    },
  );

  it.each([
    ["declined", "approved", "Estimate declined"],
    ["approved", "declined", "Estimate approved"],
  ] as const)(
    "Given a declined estimate, when Approve is posted, then it answers 409 with the answer that stands and nothing changes; and the other way round (%s, then %s)",
    async (stands, pressed, words) => {
      const { app, decisions } = setup({ page: decided(stands), decide: "already_decided" });

      const other = await press(app, pressed);
      const same = await press(app, stands);

      expect([other.status, same.status]).toEqual([409, 200]);
      for (const { shown } of [other, same]) expect(shown).toContain(words);
      expect(decisions()).toEqual([]);
    },
  );

  it.each([
    ["replaced", closed, 410, "Bright Home Services"],
    ["expired", closed, 410, "Bright Home Services"],
    ["job_closed", closed, 410, "Bright Home Services"],
    ["email_changed", closed, 410, "Bright Home Services"],
    ["already_decided", decided("declined"), 409, "Estimate declined"],
    ["already_decided", decided("approved"), 200, "Estimate approved"],
    ["not_found", notFound, 404, LINK_BAD],
  ])(
    "Given a page left open, when it stopped being open between the read and the press (%s), then the page shows how it stands now",
    async (outcome, after, status, words) => {
      const { app } = setup({ decide: outcome, after });

      const page = await press(app, "approved");

      expect(page.status).toBe(status);
      expect(page.shown).toContain(words);
      expect(hasButtons(page.html)).toBe(false);
    },
  );

  it("Given no `decision`, another value, two values or a JSON body, when it is posted, then it answers 400 and nothing changes; over 1 KB answers 413", async () => {
    const { app, decisions } = setup();

    const bad = [
      await post(app, ""),
      await post(app, "other=approved"),
      await post(app, "decision=maybe"),
      await post(app, "decision=approved&decision=declined"),
      await post(app, "decision=approved&decision=approved"),
      await post(app, '{"decision":"approved"}', { type: "application/json" }),
    ];
    const big = await post(app, `decision=approved&x=${"x".repeat(1100)}`);

    expect(bad.map((page) => page.status)).toEqual([400, 400, 400, 400, 400, 400]);
    expect(big.status).toBe(413);
    expect(decisions()).toEqual([]);
  });

  it("Given a link with an address in it, when it is opened and answered, then the database is asked with that address's hash each time, and no log line holds it", async () => {
    const { app, reads, decisions, lines } = setup();
    const token = makeEstimateToken(SECRET, BUSINESS, ESTIMATE, INBOX);

    await open(app, token);
    const page = await post(app, "decision=approved", { token });

    expect(page.status).toBe(200);
    expect(reads()).toEqual([
      ["system", BUSINESS, ESTIMATE, INBOX],
      ["system", BUSINESS, ESTIMATE, INBOX],
    ]);
    expect(decisions()).toEqual([["system", BUSINESS, ESTIMATE, "approved", INBOX]]);
    expect(lines.join("\n")).not.toContain(INBOX);
  });
});

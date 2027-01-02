// B126 acceptance "Receipt page" and "Permissions" through createApp().request(), on a fake
// database that answers messaging.receipt_page like the real one (supabase/tests/receipt_email.sql).
// Spec: agent-os/specs/2026-12-19-0135-receipt-email; the logo in place of the initials:
// agent-os/specs/2026-12-21-0730-business-logo (B148).
import { PRODUCT_NAME } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import * as storageIntegration from "../../../../integrations/storage";
import {
  createFakeLogoReader,
  createOffLogoReader,
  type LogoReader,
} from "../../../../integrations/storage";
import { loadConfig } from "../../../../platform/config";
import { createFakeDb, type Db } from "../../../../platform/db";
import { rejectAllTokens } from "../../../../platform/http";
import type { LogFields, Logger, LogLevel } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { makeLogoToken } from "../../../files";
import { makeReceiptToken, makeUnsubscribeToken } from "../../index";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const OTHER_BUSINESS_JOB = "0193b6a0-7c00-7000-8000-0000000000c9";
const SECRET = "test-email-link-secret-0123456789abcdef";
const OTHER_SECRET = "other-email-link-secret-0123456789abcdef";

/**
 * What messaging.receipt_page answers for a done job. Closed 21:04 UTC on Dec 17, which is
 * 3:04 PM in Chicago (the design's "Paid · Dec 17, 3:04 PM").
 */
const found = (change: Record<string, unknown> = {}) => ({
  outcome: "found",
  business: { name: "Lock Pros", phone: "+15125550100" },
  number: 1042,
  closedAt: "2026-12-17T21:04:00+00:00",
  timeZone: "America/Chicago",
  customerName: "Maria Garcia",
  address: "412 7th Ave, Park Slope",
  title: "Lockout",
  amountCents: 37000,
  lines: null,
  taxBasisPoints: 0,
  taxCents: 0,
  paymentMethod: "cash",
  ...change,
});

const expired = {
  outcome: "expired",
  business: { name: "Lock Pros", phone: "+15125550100" },
};

/** What the driver throws when the connection is lost (B844). */
const connectionLost = () =>
  Object.assign(new Error("write CONNECTION_CLOSED db.internal:5432"), {
    code: "CONNECTION_CLOSED",
  });

/** A logger that keeps every line with its fields (child fields too). */
function recordingLogger() {
  const lines: { level: LogLevel; message: string; fields: LogFields }[] = [];
  const make = (base: LogFields): Logger => {
    const keep =
      (level: LogLevel) =>
      (message: string, fields: LogFields = {}) =>
        lines.push({ level, message, fields: { ...base, ...fields } });
    return {
      debug: keep("debug"),
      info: keep("info"),
      warn: keep("warn"),
      error: keep("error"),
      fatal: keep("fatal"),
      child: (fields) => make({ ...base, ...fields }),
    };
  };
  return { logger: make({}), lines };
}

function setup({
  answer = found() as Record<string, unknown>,
  dbDown = false,
  lost,
  logoReader,
}: {
  answer?: Record<string, unknown>;
  dbDown?: boolean;
  /** The database throws this at every query (B844). */
  lost?: Error;
  /** B148: the LogoReader (integrations/storage); not set: as app.ts wires it today. */
  logoReader?: LogoReader;
} = {}) {
  const fake = createFakeDb((text, params) => {
    if (lost) throw lost;
    if (text.includes("receipt_page")) {
      const [businessId, jobId] = params;
      return [
        {
          answer: businessId === BUSINESS && jobId === JOB ? answer : { outcome: "not_found" },
        },
      ];
    }
    return [];
  });
  const { logger, lines } = recordingLogger();
  const errorReporter = createFakeErrorReporter();
  const app = createApp({
    logger,
    errorReporter,
    verifyToken: rejectAllTokens,
    ...(dbDown ? {} : { db: fake as Db }),
    emailLinks: { secret: SECRET, publicApiUrl: "https://api.example.com" },
    ...(logoReader === undefined ? {} : { logoReader }),
  } as Parameters<typeof createApp>[0]);
  const pageCalls = () => fake.calls.filter((call) => call.text.includes("receipt_page"));
  return { app, db: fake, lines, pageCalls, captured: errorReporter.captured };
}

const goodToken = () => makeReceiptToken(SECRET, BUSINESS, JOB);

const open = async (app: ReturnType<typeof setup>["app"], token: string) => {
  const response = await app.request(`/r/${token}`);
  return { response, html: await response.text() };
};

/** The page's words, tags stripped, so a test reads what a person sees. */
const shownText = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

const showsPhone = (html: string) => /512-555-0100|\+15125550100/.test(html);

/** A token that is not ours in each way the spec names. */
function badTokens() {
  const good = goodToken();
  const middle = Math.floor(good.length / 2);
  const changed = `${good.slice(0, middle)}${good[middle] === "A" ? "B" : "A"}${good.slice(middle + 1)}`;
  return {
    otherSecret: makeReceiptToken(OTHER_SECRET, BUSINESS, JOB),
    changed,
    unsubscribe: makeUnsubscribeToken(SECRET, BUSINESS, "maria@example.com"),
    malformed: "v1.not-a-real-token",
    tooShort: "v1.",
  };
}

describe("receipt page", () => {
  it(`Given a receipt token of a done job paid in cash, when GET /r/{token} is opened, then it answers 200 HTML with the business initials, name and phone, "Paid in cash" and the close time in the business's time zone, "Receipt R-<job number>", the job type and amount, and "Sent with ${PRODUCT_NAME}"`, async () => {
    const { app } = setup();

    const { response, html } = await open(app, goodToken());

    const shown = shownText(html);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^text\/html/);
    expect(shown).toMatch(/\bLP\b/);
    expect(shown).toContain("Lock Pros");
    expect(showsPhone(html)).toBe(true);
    expect(shown).toContain("Paid");
    expect(shown).toContain("Dec 17");
    expect(shown).toContain("3:04 PM");
    expect(shown).toContain("Receipt R-1042");
    expect(shown).toContain("Lockout");
    expect(shown).toContain("$370.00");
    expect(shown).toContain("Paid in cash");
    expect(shown).toContain(`Sent with ${PRODUCT_NAME}`);
  });

  it('Given a customer "Maria Garcia", when the page is shown, then it says "Maria G." with the job address, and not who did the job', async () => {
    const { app } = setup();

    const { html } = await open(app, goodToken());

    const shown = shownText(html);
    expect(shown).toContain("Maria G.");
    expect(shown).toContain("412 7th Ave, Park Slope");
    expect(shown).not.toContain("Done by");
    expect(html).not.toContain("Garcia");
    expect(html).not.toMatch(/Dani|Rosen/);
  });

  it("Given a customer with no name (or erased), when the page is shown, then that name is left out and the rest shows", async () => {
    const { app } = setup({ answer: found({ customerName: null }) });

    const { response, html } = await open(app, goodToken());

    const shown = shownText(html);
    expect(response.status).toBe(200);
    expect(shown).not.toContain("null");
    expect(shown).not.toContain("undefined");
    expect(shown).toContain("412 7th Ave, Park Slope");
    expect(shown).toContain("Receipt R-1042");
  });

  it.each([
    ["card", "Paid by card"],
    ["check", "Paid by check"],
    ["zelle", "Paid by Zelle"],
    ["venmo", "Paid by Venmo"],
  ])(
    'Given payment methods card, check, zelle and venmo (%s), when the page is shown, then it says "%s", and never card digits',
    async (paymentMethod, words) => {
      const { app } = setup({ answer: found({ paymentMethod }) });

      const { html } = await open(app, goodToken());

      const shown = shownText(html);
      expect(shown).toContain(words);
      expect(shown).not.toContain("Paid in cash");
      expect(shown).not.toMatch(/••••|\*\*\*\*|ending in/i);
    },
  );

  it("Given a done job with parts, when the page is shown, then no part name or part cost shows, and no tech share, business share, percent, customer phone or customer email", async () => {
    // A database answer with more than the page may show: the page must show none of it.
    const { app } = setup({
      answer: found({
        parts: [{ name: "Kwikset cylinder", quantity: 1, costCents: 4512, paidBy: "tech" }],
        techShareCents: 14800,
        businessShareCents: 22200,
        techPercent: 40,
        customerPhone: "+15551260001",
        customerEmail: "maria@example.com",
      }),
    });

    const { response, html } = await open(app, goodToken());

    expect(response.status).toBe(200);
    for (const secret of [
      "Kwikset",
      "45.12",
      "$148.00",
      "$222.00",
      "40%",
      "5551260001",
      "555-126-0001",
      "maria@example.com",
    ]) {
      expect(html, secret).not.toContain(secret);
    }
  });

  it("Given an owner corrected the amount after the close, when the page is shown, then it shows the new amount", async () => {
    const { app } = setup({ answer: found({ amountCents: 40000 }) });

    const { html } = await open(app, goodToken());

    expect(shownText(html)).toContain("$400.00");
    expect(html).not.toContain("$370.00");
  });

  // Spec: agent-os/specs/2027-01-02-0230-service-fee-and-part-prices (B1009)
  it("Given a fee and parts with a customer price, then the page says each on its line and the total, and never a cost the database might send", async () => {
    const { app } = setup({
      answer: found({
        amountCents: 25900,
        lines: {
          jobCents: 13500,
          serviceFeeCents: 4900,
          parts: [
            {
              name: "Deadbolt <b>",
              quantity: 2,
              amountCents: 7500,
              costCents: 4012,
              paidBy: "tech",
            },
          ],
        },
      }),
    });

    const { html } = await open(app, goodToken());
    const text = shownText(html);

    for (const line of ["Lockout $135.00", "Service fee $49.00", "$75.00", "Total paid $259.00"]) {
      expect(text.replace(/\s+/g, " ")).toContain(line);
    }
    expect(html).toContain("Deadbolt &lt;b&gt; x2");
    expect(html).not.toContain("40.12");
  });

  // Spec: agent-os/specs/2026-12-26-0900-tax-on-top (B718)
  it("Given a taxed receipt, then the page shows the price, the tax with its rate and the total paid; without tax there is neither a tax line nor the total again", async () => {
    const taxed = setup({ answer: found({ taxBasisPoints: 825, taxCents: 3053 }) });
    const plain = setup({ answer: found({}) });

    const text = shownText((await open(taxed.app, goodToken())).html);

    expect(text).toContain("$370.00");
    expect(text).toMatch(/Tax 8\.25%\s*\$30\.53/);
    expect(text).toMatch(/Lockout\s*\$370\.00\s*Tax[\s\S]*Total paid\s*\$400\.53\s*Address/);
    expect(shownText((await open(plain.app, goodToken())).html)).not.toMatch(/Tax|Total/);
  });

  it("Given a receipt, then who it is for, the total and how and when it was paid come first, then the job and where (B918)", async () => {
    const { app } = setup();

    const text = shownText((await open(app, goodToken())).html);

    expect(text).toMatch(
      /R-1042 for Maria G\.\s*\$370\.00\s*Paid in cash, Dec 17, 3:04 PM\s*Lockout\s*\$370\.00\s*Address\s*412 7th Ave/,
    );
  });

  it("Given a business with a phone, then the receipt says whom to call when something is not right; with no phone it does not (B918)", async () => {
    const bare = setup({ answer: found({ business: { name: "Lock Pros", phone: null } }) });

    const { html } = await open(setup().app, goodToken());

    expect(shownText(html)).toContain("Something not right?");
    expect(html).toContain('href="tel:+15125550100"');
    const quiet = (await open(bare.app, goodToken())).html;
    expect(quiet).not.toMatch(/Something not right|tel:/);
  });

  it("Given the receipt page, then it has no blue: the business's page, not ours (B918)", async () => {
    const { html } = await open(setup().app, goodToken());

    expect(html).not.toMatch(/#155EEF|#1D63ED|#E8F0FF/i);
  });

  it('Given names or an address with < > & ", when the page is shown, then they are escaped', async () => {
    const { app } = setup({
      answer: found({
        business: { name: 'Locks <b>&</b> "Keys"', phone: "+15125550100" },
        customerName: "Ana <script>x</script>",
        address: '1 <i>Main</i> & "St"',
        title: "Lock<u>out</u>",
      }),
    });

    const { html } = await open(app, goodToken());

    for (const raw of ["<b>", "<script>", "<i>", "<u>"]) expect(html).not.toContain(raw);
    expect(html).toContain("Locks &lt;b&gt;&amp;&lt;/b&gt; &quot;Keys&quot;");
    expect(html).toContain("1 &lt;i&gt;Main&lt;/i&gt; &amp; &quot;St&quot;");
    expect(html).toContain("Lock&lt;u&gt;out&lt;/u&gt;");
  });

  it('Given a close more than 7 days ago, when the page is opened, then it answers 410 with "This link has expired" and only the business name and phone (no address, no tech, no amount)', async () => {
    const { app } = setup({ answer: expired });

    const { response, html } = await open(app, goodToken());

    const shown = shownText(html);
    expect(response.status).toBe(410);
    expect(response.headers.get("content-type")).toMatch(/^text\/html/);
    expect(shown).toContain("This link has expired");
    expect(shown).toContain("Lock Pros");
    expect(showsPhone(html)).toBe(true);
    for (const hidden of ["412 7th", "Done by", "Dani", "Maria", "$", "Total paid", "R-1042"]) {
      expect(shown, hidden).not.toContain(hidden);
    }
  });

  it('Given a token we did not make, a changed token, an unsubscribe token, or a malformed one, when the page is opened, then it answers 404 "This link does not work"', async () => {
    const { app, db } = setup();

    const answers = [];
    for (const [kind, token] of Object.entries(badTokens())) {
      const { response, html } = await open(app, token);
      answers.push({
        kind,
        status: response.status,
        html: /^text\/html/.test(response.headers.get("content-type") ?? ""),
        says: html.includes("This link does not work"),
      });
    }

    expect(answers).toEqual(
      Object.keys(badTokens()).map((kind) => ({ kind, status: 404, html: true, says: true })),
    );
    // A bad token costs no database call.
    expect(db.calls).toEqual([]);
  });

  it('Given a token of a canceled, deleted or not yet done job, or of a removed business, when the page is opened, then it answers 404 "This link does not work"', async () => {
    const { app, pageCalls } = setup({ answer: { outcome: "not_found" } });

    const { response, html } = await open(app, goodToken());

    expect(pageCalls()).toHaveLength(1);
    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toMatch(/^text\/html/);
    expect(html).toContain("This link does not work");
  });

  // B742. Spec: agent-os/specs/2026-12-26-1810-unreadable-answers
  it("Given the receipt page, when the database answers something its repo can't read, then it answers 500 and it is reported once", async () => {
    const { app, captured } = setup({ answer: found({ amountCents: "a lot" }) });

    const { response, html } = await open(app, goodToken());

    expect(response.status).toBe(500);
    expect(JSON.parse(html).error.code).toBe("internal_error");
    expect(captured).toHaveLength(1);
  });

  it('Given the database is down, when the page is opened, then it answers 503 "Try again in a minute"', async () => {
    const { app } = setup({ dbDown: true });

    const { response, html } = await open(app, goodToken());

    expect(response.status).toBe(503);
    expect(response.headers.get("content-type")).toMatch(/^text\/html/);
    expect(html).toContain("Try again in a minute");
  });

  // B844. Spec: agent-os/specs/2026-12-27-0230-lost-database
  it("Given a lost connection, when the receipt page is opened, then it answers its 503 page, and the error is logged and reported once, without the token", async () => {
    const lost = connectionLost();
    const { app, lines, captured } = setup({ lost });
    const token = goodToken();

    const { response, html } = await open(app, token);

    expect(response.status).toBe(503);
    expect(response.headers.get("content-type")).toMatch(/^text\/html/);
    expect(html).toContain("Try again in a minute");
    const requestId = response.headers.get("x-request-id");
    expect(requestId).toBeTruthy();
    expect(captured).toEqual([{ error: lost, context: { requestId, route: "/r/:token" } }]);
    const errors = lines.filter((line) => line.level === "error");
    expect(errors).toHaveLength(1);
    expect(errors[0]?.fields).toMatchObject({ requestId, route: "/r/:token", error: lost });
    expect(JSON.stringify([lines, captured])).not.toContain(token);
  });

  it("Given any answer of the page, when its headers are read, then they have Cache-Control no-store, X-Robots-Tag noindex, Referrer-Policy no-referrer and a Content-Security-Policy with default-src 'none' and no script", async () => {
    const token = goodToken();
    const answers = {
      found: (await open(setup().app, token)).response,
      expired: (await open(setup({ answer: expired }).app, token)).response,
      notFound: (await open(setup({ answer: { outcome: "not_found" } }).app, token)).response,
      bad: (await open(setup().app, badTokens().malformed)).response,
      down: (await open(setup({ dbDown: true }).app, token)).response,
    };

    for (const [page, response] of Object.entries(answers)) {
      const csp = response.headers.get("content-security-policy") ?? "";
      expect(response.headers.get("content-type"), page).toBe("text/html; charset=utf-8");
      expect(response.headers.get("cache-control"), page).toBe("no-store");
      expect(response.headers.get("x-robots-tag"), page).toBe("noindex");
      expect(response.headers.get("referrer-policy"), page).toBe("no-referrer");
      expect(csp, page).toContain("default-src 'none'");
      expect(csp, page).not.toMatch(/script-src/);
    }
    const html = (await open(setup().app, token)).html;
    expect(html).not.toMatch(/<script\b/i);
  });

  it("Given a POST to /r/{token}, when it is sent, then nothing changes (the page has no POST)", async () => {
    const { app, db } = setup();

    const response = await app.request(`/r/${goodToken()}`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "x=1",
    });

    expect([404, 405]).toContain(response.status);
    expect(db.calls).toEqual([]);
  });

  it("Given the page is opened, when the access log is read, then it has the route pattern, never the token", async () => {
    const { app, lines } = setup();
    const token = goodToken();

    await open(app, token);
    await open(app, badTokens().malformed);

    const requests = lines.filter((line) => line.fields.route !== undefined);
    const written = JSON.stringify(lines);
    expect(requests.map((line) => [line.fields.method, line.fields.route])).toEqual([
      ["GET", "/r/:token"],
      ["GET", "/r/:token"],
    ]);
    expect(written).not.toContain(token);
    expect(written).not.toContain(token.slice(3, 23));
    expect(written).not.toContain("not-a-real-token");
    expect(written).not.toContain("Maria");
  });
});

describe("receipt page permissions", () => {
  it("Given a receipt token sealed for business A and a job of business B, when the page is opened, then it answers 404", async () => {
    const { app, pageCalls } = setup();

    const { response, html } = await open(
      app,
      makeReceiptToken(SECRET, BUSINESS, OTHER_BUSINESS_JOB),
    );

    expect(pageCalls()[0]?.params).toEqual([BUSINESS, OTHER_BUSINESS_JOB, null]);
    expect(response.status).toBe(404);
    expect(html).toContain("This link does not work");
    expect(html).not.toContain("Lock Pros");
  });

  it("Given the page is opened with no sign-in, when it answers, then it shows only this job's receipt (no login, read only)", async () => {
    const { app, pageCalls } = setup();

    const { response, html } = await open(app, goodToken());
    const other = await open(app, makeReceiptToken(SECRET, OTHER_BUSINESS, JOB));

    expect(response.status).toBe(200);
    expect(html).toContain("Receipt R-1042");
    expect(html).not.toMatch(/<form\b/i);
    expect(pageCalls().map((call) => [call.userId, ...call.params])).toEqual([
      ["system", BUSINESS, JOB, null],
      ["system", OTHER_BUSINESS, JOB, null],
    ]);
    expect(other.response.status).toBe(404);
  });
});

// B148: the business logo on the receipt page. messaging.receipt_page answers `logoId` (the
// ready logo, files.current_logo) next to its other keys; the page shows the logo link
// PUBLIC_API_URL/logo/<token> made by the files module, never a signed Storage link.
const LOGO = "0193b6a0-7c00-7000-8000-0000000000d1";
const logoLink = () => `https://api.example.com/logo/${makeLogoToken(SECRET, BUSINESS, LOGO)}`;

/** The `<img>` tags of the page with their attributes. */
const imagesOf = (html: string) =>
  [...html.matchAll(/<img\b[^>]*>/gi)].map(([tag]) => ({
    tag,
    src: /\bsrc="([^"]*)"/.exec(tag)?.[1]?.replace(/&amp;/g, "&"),
    alt: /\balt="([^"]*)"/.exec(tag)?.[1],
  }));

/** The CSP's sources of one directive, or null when it has none. */
const cspSources = (csp: string, directive: string) => {
  const part = csp
    .split(";")
    .map((one) => one.trim())
    .find((one) => one.startsWith(`${directive} `));
  return part ? part.split(/\s+/).slice(1) : null;
};

describe("receipt page logo (B148)", () => {
  it('Given the business has a logo, when the customer opens the receipt page, then it shows an image with the logo link and `alt=""` in place of the initials badge, with the business name next to it', async () => {
    const { app } = setup({
      answer: found({ logoId: LOGO }),
      logoReader: createFakeLogoReader(),
    });

    const { response, html } = await open(app, goodToken());

    expect(response.status).toBe(200);
    expect(imagesOf(html)).toEqual([expect.objectContaining({ src: logoLink(), alt: "" })]);
    expect(html).not.toContain('class="badge"');
    expect(shownText(html)).not.toMatch(/\bLP\b/);
    const header = html.slice(html.indexOf("<img"), html.indexOf("Paid ·"));
    expect(header).toContain("Lock Pros");
    expect(html).not.toContain("storage.fake.invalid");
  });

  it("Given the business has no logo, when the customer opens the receipt page, then it shows the initials badge as today", async () => {
    const { app } = setup({
      answer: found({ logoId: null }),
      logoReader: createFakeLogoReader(),
    });

    const { response, html } = await open(app, goodToken());

    expect(response.status).toBe(200);
    expect(imagesOf(html)).toEqual([]);
    expect(shownText(html)).toMatch(/\bLP\b/);
    expect(shownText(html)).toContain("Lock Pros");
  });

  it("Given the business has a logo and the receipt link is expired (410), when the customer opens it, then the page shows the logo image too", async () => {
    const { app } = setup({
      answer: { ...expired, logoId: LOGO },
      logoReader: createFakeLogoReader(),
    });

    const { response, html } = await open(app, goodToken());

    expect(response.status).toBe(410);
    expect(imagesOf(html)).toEqual([expect.objectContaining({ src: logoLink(), alt: "" })]);
    expect(shownText(html)).toContain("Lock Pros");
    expect(shownText(html)).toContain("This link has expired");
  });

  it("Given the receipt page, when its headers are read, then the CSP allows images only from the API origin and the Storage origin and still allows no script", async () => {
    const reader = createFakeLogoReader();
    const token = goodToken();
    const answers = {
      found: await open(setup({ answer: found({ logoId: LOGO }), logoReader: reader }).app, token),
      expired: await open(
        setup({ answer: { ...expired, logoId: LOGO }, logoReader: reader }).app,
        token,
      ),
    };

    for (const [page, { response, html }] of Object.entries(answers)) {
      const csp = response.headers.get("content-security-policy") ?? "";
      const images = cspSources(csp, "img-src");
      expect(images, page).not.toBeNull();
      expect(images, page).toContain("https://api.example.com");
      expect(images?.length, page).toBeLessThanOrEqual(2);
      for (const source of images ?? []) {
        expect(source, page).toMatch(/^https:\/\/[a-z0-9.-]+(:\d+)?$/);
      }
      expect(csp, page).toContain("default-src 'none'");
      expect(csp, page).not.toMatch(/script-src/);
      expect(html, page).not.toMatch(/<script\b/i);
    }
  });

  it("Given the same logo, when the page is opened twice, then both show the same logo link", async () => {
    const { app } = setup({
      answer: found({ logoId: LOGO }),
      logoReader: createFakeLogoReader(),
    });

    const first = await open(app, goodToken());
    const second = await open(app, goodToken());

    expect(imagesOf(first.html)[0]?.src).toBe(logoLink());
    expect(imagesOf(second.html)[0]?.src).toBe(imagesOf(first.html)[0]?.src);
  });

  it("Given the business has a logo and the logo reader is `off`, when the receipt page shows, then it shows the initials and no logo link, and the logo link answers 404", async () => {
    const { app } = setup({
      answer: found({ logoId: LOGO }),
      logoReader: createOffLogoReader(),
    });

    const { response, html } = await open(app, goodToken());
    const logo = await app.request(new URL(logoLink()).pathname);

    expect(response.status).toBe(200);
    expect(imagesOf(html)).toEqual([]);
    expect(html).not.toContain("/logo/");
    expect(shownText(html)).toMatch(/\bLP\b/);
    expect(logo.status).toBe(404);
  });

  it("Given the page is opened with a logo, when the logs are read, then they hold no logo link or its token", async () => {
    const { app, lines } = setup({
      answer: found({ logoId: LOGO }),
      logoReader: createFakeLogoReader(),
    });

    await open(app, goodToken());

    const logged = JSON.stringify(lines);
    expect(logged).not.toContain(makeLogoToken(SECRET, BUSINESS, LOGO));
    expect(logged).not.toContain("/logo/");
  });
});

// B318: the real Supabase logo reader (built from config, no network). The receipt page lets
// images load from the API and the Storage origin only. Spec: agent-os/specs/2026-12-21-2227-logo-reader
describe("receipt page logo with the reader on (B318)", () => {
  it("Given the reader is on and the business has a logo, when the receipt page shows, then its CSP `img-src` holds the API origin and the `SUPABASE_URL` origin only", async () => {
    const make = (storageIntegration as unknown as Record<string, unknown>).createLogoReader as
      | ((config: unknown, deps: { fetch: typeof globalThis.fetch }) => LogoReader)
      | undefined;
    if (!make) throw new Error("createLogoReader is not exported from integrations/storage");
    const noNetwork = (async () => {
      throw new Error("no network in tests");
    }) as typeof globalThis.fetch;
    const reader = make(
      loadConfig({
        TRUSTED_PROXY_COUNT: "1",
        LIMITS_HMAC_SECRET: "l".repeat(32),
        RESERVED_NAMES_HMAC_SECRET: "r".repeat(32),
        STORAGE_PROVIDER: "supabase",
        SUPABASE_URL: "https://abc.supabase.co",
        SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fake_test_key",
        SUPABASE_SECRET_KEY: "sb_secret_fake_reader_key",
      }),
      { fetch: noNetwork },
    );
    const { app } = setup({ answer: found({ logoId: LOGO }), logoReader: reader });

    const { response, html } = await open(app, goodToken());

    expect(response.status).toBe(200);
    expect(imagesOf(html)).toEqual([expect.objectContaining({ src: logoLink(), alt: "" })]);
    const csp = response.headers.get("content-security-policy") ?? "";
    expect([...(cspSources(csp, "img-src") ?? [])].sort()).toEqual(
      ["https://abc.supabase.co", "https://api.example.com"].sort(),
    );
  });
});

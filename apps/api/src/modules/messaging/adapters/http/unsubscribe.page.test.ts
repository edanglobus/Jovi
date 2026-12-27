// B125 acceptance "Unsubscribe pages" through createApp().request(), on a fake database that
// answers messaging.unsubscribe_target and messaging.unsubscribe_email.
// Spec: agent-os/specs/2026-12-15-1950-email-unsubscribe
import { type ApiError, MAX_PAGE_BODY_BYTES } from "@jovi/shared";
import postgres from "postgres";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeEmailSender } from "../../../../integrations/email";
import { createFakePushSender } from "../../../../integrations/push";
import { createFakeDb, type Db } from "../../../../platform/db";
import { rejectAllTokens } from "../../../../platform/http";
import type { LogFields, Logger, LogLevel } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { createTestEmailCap, createTestUses } from "../../../../platform/testing";
import { createMessagingModule, makeUnsubscribeToken } from "../../index";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const GONE = "0193b6a0-7c00-7000-8000-00000000000c";
const SECRET = "test-email-link-secret-0123456789abcdef";
const OTHER_SECRET = "other-email-link-secret-0123456789abcdef";
const EMAIL = "dana@example.com";

const goodToken = () => makeUnsubscribeToken(SECRET, BUSINESS, EMAIL);
const pathOf = (token: string) => `/email/unsubscribe/${token}`;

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
  name = "Key Pro",
  dbDown = false,
  isUnreadable = false,
  lost,
}: {
  name?: string;
  dbDown?: boolean;
  isUnreadable?: boolean;
  /** The database throws this at every query (B844). */
  lost?: Error;
} = {}) {
  // The list, as the table keeps it: one row per business and address (the key).
  const list: { businessId: string; email: string }[] = [];
  const fake = createFakeDb((text, params) => {
    if (isUnreadable) return [{ answer: { outcome: "found", name: null } }];
    if (text.includes("unsubscribe_target")) {
      const [businessId] = params;
      return [
        { answer: businessId === BUSINESS ? { outcome: "found", name } : { outcome: "not_found" } },
      ];
    }
    if (text.includes("unsubscribe_email")) {
      const [businessId, email] = params;
      if (businessId !== BUSINESS) return [{ answer: { outcome: "not_found" } }];
      const key = String(email).trim().toLowerCase();
      if (!list.some((row) => row.businessId === businessId && row.email === key))
        list.push({ businessId: String(businessId), email: key });
      return [{ answer: { outcome: "unsubscribed", name } }];
    }
    return [];
  });
  const lostDb = createFakeDb(() => {
    throw lost;
  });
  const { logger, lines } = recordingLogger();
  const errorReporter = createFakeErrorReporter();
  const app = createApp({
    logger,
    errorReporter,
    verifyToken: rejectAllTokens,
    ...(dbDown ? {} : { db: (lost ? lostDb : fake) as Db }),
    emailLinks: { secret: SECRET, publicApiUrl: "https://api.example.com" },
  });
  const saves = () => fake.calls.filter((call) => call.text.includes("unsubscribe_email")).length;
  return { app, list, db: fake, lines, saves, captured: errorReporter.captured };
}

const show = (app: ReturnType<typeof setup>["app"], token: string) => app.request(pathOf(token));

const press = (
  app: ReturnType<typeof setup>["app"],
  token: string,
  body = "",
  type = "application/x-www-form-urlencoded",
) => app.request(pathOf(token), { method: "POST", headers: { "content-type": type }, body });

/** A token that is not ours in each way the spec names. */
function badTokens() {
  const good = goodToken();
  const middle = Math.floor(good.length / 2);
  const changed = `${good.slice(0, middle)}${good[middle] === "A" ? "B" : "A"}${good.slice(middle + 1)}`;
  return {
    changed,
    otherSecret: makeUnsubscribeToken(OTHER_SECRET, BUSINESS, EMAIL),
    malformed: "v1.not-a-real-token",
    tooShort: "v1.",
  };
}

describe("unsubscribe pages", () => {
  it("Given a good token, when the link is opened (GET), then it answers 200 HTML with the business name and one Unsubscribe button that posts to the same path, and nothing is saved", async () => {
    const { app, list, saves } = setup();
    const token = goodToken();

    const response = await show(app, token);

    const html = await response.text();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^text\/html/);
    expect(html).toContain("Key Pro");
    expect(html.match(/<form\b/gi)).toHaveLength(1);
    expect(html).toMatch(/<form[^>]*method="post"/i);
    expect(html).toMatch(new RegExp(`<form[^>]*action="${pathOf(token)}"`, "i"));
    expect(html.match(/<button\b[^>]*>\s*Unsubscribe\s*<\/button>/gi)).toHaveLength(1);
    expect(saves()).toBe(0);
    expect(list).toEqual([]);
  });

  it('Given a good token, when the button is pressed (POST), then it answers 200 HTML "You are unsubscribed" with the business name, and the address is on that business\'s list', async () => {
    const { app, list } = setup();

    const response = await press(app, goodToken());

    const html = await response.text();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^text\/html/);
    expect(html).toContain("You are unsubscribed");
    expect(html).toContain("Key Pro");
    expect(list).toEqual([{ businessId: BUSINESS, email: EMAIL }]);
  });

  it('Given a good token, when a mail app POSTs "List-Unsubscribe=One-Click", then the address is on the list', async () => {
    const { app, list } = setup();

    const response = await press(app, goodToken(), "List-Unsubscribe=One-Click");

    expect(response.status).toBe(200);
    expect(list).toEqual([{ businessId: BUSINESS, email: EMAIL }]);
  });

  it("Given an address already on the list, when POST is sent again, then it answers the same page and the list has one row", async () => {
    const { app, list } = setup();
    const token = goodToken();
    const first = await press(app, token);
    const firstHtml = await first.text();

    const again = await press(app, token, "List-Unsubscribe=One-Click");

    expect(again.status).toBe(200);
    expect(await again.text()).toBe(firstHtml);
    expect(list).toHaveLength(1);
  });

  it('Given a changed token, a token from another secret or a malformed token, when GET or POST is sent, then it answers 404 HTML "This link does not work" and nothing is saved', async () => {
    const { app, db, list } = setup();

    const answers = [];
    for (const [kind, token] of Object.entries(badTokens())) {
      for (const response of [await show(app, token), await press(app, token)]) {
        answers.push({
          kind,
          status: response.status,
          html: /^text\/html/.test(response.headers.get("content-type") ?? ""),
          says: (await response.text()).includes("This link does not work"),
        });
      }
    }

    expect(answers).toEqual(
      Object.keys(badTokens()).flatMap((kind) => [
        { kind, status: 404, html: true, says: true },
        { kind, status: 404, html: true, says: true },
      ]),
    );
    // A bad token costs no database call.
    expect(db.calls).toEqual([]);
    expect(list).toEqual([]);
  });

  it('Given a token of a removed business, when GET or POST is sent, then it answers 404 HTML "This link does not work" and nothing is saved', async () => {
    const { app, list } = setup();
    const token = makeUnsubscribeToken(SECRET, GONE, EMAIL);

    const responses = [await show(app, token), await press(app, token)];

    for (const response of responses) {
      expect(response.status).toBe(404);
      expect(response.headers.get("content-type")).toMatch(/^text\/html/);
      expect(await response.text()).toContain("This link does not work");
    }
    expect(list).toEqual([]);
  });

  it('Given the database is down, when POST is sent, then it answers 503 HTML "Try again in a minute"', async () => {
    const { app } = setup({ dbDown: true });

    const response = await press(app, goodToken());

    expect(response.status).toBe(503);
    expect(response.headers.get("content-type")).toMatch(/^text\/html/);
    expect(await response.text()).toContain("Try again in a minute");
  });

  // B844. Spec: agent-os/specs/2026-12-27-0230-lost-database
  it("Given a lost connection, when the unsubscribe page is opened, then it answers its 503 page, and the error is logged and reported once, without the token", async () => {
    const lost = connectionLost();
    const { app, lines, captured } = setup({ lost });
    const token = goodToken();

    const response = await show(app, token);

    expect(response.status).toBe(503);
    expect(response.headers.get("content-type")).toMatch(/^text\/html/);
    expect(await response.text()).toContain("Try again in a minute");
    const requestId = response.headers.get("x-request-id");
    expect(requestId).toBeTruthy();
    expect(captured).toEqual([
      { error: lost, context: { requestId, route: "/email/unsubscribe/:token" } },
    ]);
    const errors = lines.filter((line) => line.level === "error");
    expect(errors).toHaveLength(1);
    expect(errors[0]?.fields).toMatchObject({
      requestId,
      route: "/email/unsubscribe/:token",
      error: lost,
    });
    expect(JSON.stringify([lines, captured])).not.toContain(token);
  });

  it('Given a lost connection, when Unsubscribe is pressed, then the page says "We can\'t tell if this was saved. Open the link and try again."', async () => {
    const { app } = setup({ lost: connectionLost() });

    const response = await press(app, goodToken());

    const shown = (await response.text()).replaceAll("&#39;", "'");
    expect(response.status).toBe(503);
    expect(response.headers.get("content-type")).toMatch(/^text\/html/);
    expect(shown).toContain("We can't tell if this was saved. Open the link and try again.");
    expect(shown).not.toContain("Nothing changed");
  });

  it("Given a database that is too busy, when Unsubscribe is pressed, then the page still says nothing changed", async () => {
    const lost = new postgres.PostgresError({ code: "57014", message: "timeout" });
    const { app } = setup({ lost });

    const response = await press(app, goodToken());

    expect(response.status).toBe(503);
    expect(await response.text()).toContain("Nothing changed.");
  });

  // B742. Spec: agent-os/specs/2026-12-26-1810-unreadable-answers
  it("Given the database is down, when the unsubscribe page is asked for (GET), then it answers its 503 page, as before", async () => {
    const { app } = setup({ dbDown: true });

    const response = await show(app, goodToken());

    expect(response.status).toBe(503);
    expect(response.headers.get("content-type")).toMatch(/^text\/html/);
    expect(await response.text()).toContain("Try again in a minute");
  });

  it.each([
    ["GET", show],
    ["POST", press],
  ] as const)(
    "Given the unsubscribe page (%s), when the database answers something its repo can't read, then it answers 500 and it is reported once",
    async (_method, send) => {
      const { app, captured } = setup({ isUnreadable: true });

      const response = await send(app, goodToken());

      expect(response.status).toBe(500);
      expect(((await response.json()) as ApiError).error.code).toBe("internal_error");
      expect(captured).toHaveLength(1);
    },
  );

  it("Given a POST body over 1 KiB, when it is sent, then it answers 413 and nothing is saved", async () => {
    const { app, list, saves } = setup();
    const big = `List-Unsubscribe=One-Click&${"a".repeat(MAX_PAGE_BODY_BYTES)}`;
    const token = goodToken();

    const sized = await app.request(pathOf(token), {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        "content-length": String(big.length),
      },
      body: big,
    });
    // No Content-Length: a streamed body is counted too.
    const streamed = await app.request(pathOf(token), { method: "POST", body: big });

    expect(MAX_PAGE_BODY_BYTES).toBe(1024);
    expect([sized.status, streamed.status]).toEqual([413, 413]);
    expect(saves()).toBe(0);
    expect(list).toEqual([]);
  });

  it("Given a business name with <script>, when the page is shown, then it is escaped", async () => {
    const name = `Key <script>alert("x")</script> & Co`;
    const { app } = setup({ name });
    const token = goodToken();

    const pages = [await (await show(app, token)).text(), await (await press(app, token)).text()];

    for (const html of pages) {
      expect(html).not.toContain("<script>");
      expect(html).toContain("Key &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; Co");
    }
  });

  it("Given any page answer, when its headers are read, then it has text/html utf-8, Cache-Control no-store, Referrer-Policy no-referrer, X-Robots-Tag noindex and the CSP with default-src 'none' and frame-ancestors 'none'", async () => {
    const { app } = setup();
    const down = setup({ dbDown: true });
    const token = goodToken();

    const responses = {
      show: await show(app, token),
      done: await press(app, token),
      bad: await show(app, badTokens().malformed),
      badPost: await press(app, badTokens().changed),
      down: await press(down.app, token),
    };

    for (const [page, response] of Object.entries(responses)) {
      const csp = response.headers.get("content-security-policy") ?? "";
      expect(response.headers.get("content-type"), page).toBe("text/html; charset=utf-8");
      expect(response.headers.get("cache-control"), page).toBe("no-store");
      expect(response.headers.get("referrer-policy"), page).toBe("no-referrer");
      expect(response.headers.get("x-robots-tag"), page).toBe("noindex");
      expect(csp, page).toContain("default-src 'none'");
      expect(csp, page).toContain("frame-ancestors 'none'");
      expect(csp, page).toContain("form-action 'self'");
    }
  });

  it("Given an unsubscribe request, when the request log line is written, then it has the route pattern and not the token or the address", async () => {
    const { app, lines } = setup();
    const token = goodToken();

    await show(app, token);
    await press(app, token, "List-Unsubscribe=One-Click");
    await show(app, badTokens().malformed);

    const requests = lines.filter((line) => line.fields.route !== undefined);
    const written = JSON.stringify(lines);
    expect(requests.map((line) => [line.fields.method, line.fields.route])).toEqual([
      ["GET", "/email/unsubscribe/:token"],
      ["POST", "/email/unsubscribe/:token"],
      ["GET", "/email/unsubscribe/:token"],
    ]);
    expect(written).not.toContain(token);
    expect(written).not.toContain(token.slice(3, 23));
    expect(written).not.toContain(EMAIL);
    expect(written).not.toContain("not-a-real-token");
  });
});

// Footer line kept here: the fake sender is an integration, and application tests may not
// import integrations (boundaries).
describe("prepared email and the fake sender", () => {
  it("Given a ready message, when the fake sender sends it, then it is accepted (checkMessage passes) and kept with the unsubscribe link", async () => {
    const db = createFakeDb((text) =>
      text.includes("email_context")
        ? [
            {
              answer: {
                outcome: "found",
                name: "Key Pro",
                address: {
                  street: "412 7th St",
                  unit: null,
                  city: "Austin",
                  region: "TX",
                  postal_code: "78701",
                  country: "US",
                },
                suppressed: false,
              },
            },
          ]
        : [],
    );
    const messaging = createMessagingModule({
      emailCap: createTestEmailCap(),
      uses: createTestUses(),
      db,
      push: createFakePushSender(),
      pushReceipts: { read: async () => new Map() },
      email: { send: async () => ({}) },
      logger: recordingLogger().logger,
      errorReporter: createFakeErrorReporter(),
      emailLinks: { secret: SECRET, publicApiUrl: "https://api.example.com" },
    });
    const sender = createFakeEmailSender();
    const prepared = await messaging.prepareCustomerEmail("0193b6a0-7c00-7000-8000-0000000000a0", {
      businessId: BUSINESS,
      to: EMAIL,
      kind: "receipt",
      idempotencyKey: "receipt-test",
      subject: "Your receipt from Key Pro",
      text: "Thanks for choosing Key Pro.",
    });
    expect(prepared).toMatchObject({ outcome: "ready" });
    const message = (prepared as { message: Parameters<typeof sender.send>[0] }).message;

    const sent = await sender.send(message);

    expect(sent.providerMessageId).toBe("fake-1");
    expect(sender.sent[0]?.unsubscribeUrl).toBe(message.unsubscribeUrl);
    expect(sender.sent[0]?.unsubscribeUrl).toMatch(
      /^https:\/\/api\.example\.com\/email\/unsubscribe\/v1\./,
    );
  });
});

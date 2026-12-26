import { describe, expect, it } from "vitest";
import { loadConfig } from "../../platform/config";
import { createLogger } from "../../platform/logger";
import { createEmailSender, createFakeEmailSender, EmailSendFailed } from "./index";
import { createResendEmailSender } from "./resend";

const required = {
  TRUSTED_PROXY_COUNT: "1",
  LIMITS_HMAC_SECRET: "l".repeat(32),
  RESERVED_NAMES_HMAC_SECRET: "r".repeat(32),
};
const key = "re_secretkey123";
const from = "Jovi <jobs@mail.example.com>";
const message = {
  to: "ann@example.com",
  subject: "Your receipt",
  text: "Thanks",
  html: "<p>Thanks</p>",
};

type Call = { url: string; init: RequestInit };
function fakeFetch(answer: () => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return answer();
  }) as typeof globalThis.fetch;
  return { fetch, calls };
}
const ok = () => new Response(JSON.stringify({ id: "re-1" }), { status: 200 });
const body = (c: Call) => JSON.parse(String(c.init.body));
const header = (c: Call, name: string) => new Headers(c.init.headers).get(name);
const sender = (f: typeof globalThis.fetch) =>
  createResendEmailSender({ apiKey: key, from, fetch: f });
const failure = async (f: typeof globalThis.fetch) =>
  sender(f)
    .send(message)
    .then(
      () => undefined,
      (e) => e as EmailSendFailed,
    );

describe("fake email sender", () => {
  it("Given the fake sender, when a message is sent, then it is kept in sent and the answer id is fake-1", async () => {
    const fake = createFakeEmailSender();

    const result = await fake.send(message);

    expect(fake.sent).toEqual([message]);
    expect(result.providerMessageId).toBe("fake-1");
  });

  it("Given the fake sender, when the caller changes the message after sending, then the kept copy does not change", async () => {
    const fake = createFakeEmailSender();
    const mine = { ...message };

    await fake.send(mine);
    mine.subject = "changed";

    expect(fake.sent[0]?.subject).toBe("Your receipt");
  });

  it("Given the fake sender and a bad replyTo, when a message is sent, then it throws EmailSendFailed with reason rejected and keeps nothing", async () => {
    const fake = createFakeEmailSender();

    const error = await fake.send({ ...message, replyTo: "a@b.c\r\nBcc: x@y.z" }).catch((e) => e);

    expect(error).toBeInstanceOf(EmailSendFailed);
    expect(error.reason).toBe("rejected");
    expect(fake.sent).toEqual([]);
  });
});

describe("Resend adapter", () => {
  it("Given the Resend adapter, when a message is sent, then it POSTs https://api.resend.com/emails with Bearer key and JSON from, to as a one-item list, subject, text and html, and answers the returned id", async () => {
    const { fetch, calls } = fakeFetch(ok);

    const result = await sender(fetch).send(message);

    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe("https://api.resend.com/emails");
    expect(calls[0]?.init.method).toBe("POST");
    expect(header(calls[0] as Call, "authorization")).toBe(`Bearer ${key}`);
    expect(body(calls[0] as Call)).toMatchObject({
      from,
      to: ["ann@example.com"],
      subject: "Your receipt",
      text: "Thanks",
      html: "<p>Thanks</p>",
    });
    expect(result.providerMessageId).toBe("re-1");
  });

  it("Given a senderName, when a message is sent, then from is the quoted name with the EMAIL_FROM address", async () => {
    const { fetch, calls } = fakeFetch(ok);

    await sender(fetch).send({ ...message, senderName: "Ace Locks" });

    expect(body(calls[0] as Call).from).toBe('"Ace Locks" <jobs@mail.example.com>');
  });

  it("Given a senderName with a line break, quote or angle bracket, when a message is sent, then those characters are removed from the from name", async () => {
    const { fetch, calls } = fakeFetch(ok);

    await sender(fetch).send({ ...message, senderName: 'Ace\r\n"<Locks>"\\' });

    expect(body(calls[0] as Call).from).toBe('"AceLocks" <jobs@mail.example.com>');
  });

  it.each([
    ["a tab", "Ace\tLocks"],
    ["a line separator U+2028", "Ace\u2028Locks"],
    ["a paragraph separator U+2029", "Ace\u2029Locks"],
  ])(
    "Given a senderName with %s, when a message is sent, then it is removed from the from name",
    async (_, name) => {
      const { fetch, calls } = fakeFetch(ok);

      await sender(fetch).send({ ...message, senderName: name });

      expect(body(calls[0] as Call).from).toBe('"AceLocks" <jobs@mail.example.com>');
    },
  );

  it("Given a bare a@b.c EMAIL_FROM and a senderName, when a message is sent, then from is the quoted name with that address", async () => {
    const { fetch, calls } = fakeFetch(ok);

    await createResendEmailSender({ apiKey: key, from: "a@b.c", fetch }).send({
      ...message,
      senderName: "Ace Locks",
    });

    expect(body(calls[0] as Call).from).toBe('"Ace Locks" <a@b.c>');
  });

  it.each(["not-an-address", "a@b.c\r\nBcc: x@y.z", "Ann <ann@example.com>", "a@b.c, c@d.e"])(
    "Given replyTo %j that is not a plain email, when a message is sent, then it throws EmailSendFailed with reason rejected and nothing is sent",
    async (replyTo) => {
      const { fetch, calls } = fakeFetch(ok);

      const error = await sender(fetch)
        .send({ ...message, replyTo })
        .catch((e) => e);

      expect(error).toBeInstanceOf(EmailSendFailed);
      expect(error.reason).toBe("rejected");
      expect(error.message).not.toContain(replyTo);
      expect(calls).toHaveLength(0);
    },
  );

  it.each([
    "http://x.test/u/1",
    "https://x.test/u/1>, <https://evil.test",
    "https://x.test/u/1\r\nBcc: x@y.z",
    "https://x.test/u 1",
    "not a url",
  ])(
    "Given unsubscribeUrl %j that is not an https URL without whitespace or <>, when a message is sent, then it throws EmailSendFailed with reason rejected and nothing is sent",
    async (unsubscribeUrl) => {
      const { fetch, calls } = fakeFetch(ok);

      const error = await sender(fetch)
        .send({ ...message, unsubscribeUrl })
        .catch((e) => e);

      expect(error).toBeInstanceOf(EmailSendFailed);
      expect(error.reason).toBe("rejected");
      expect(calls).toHaveLength(0);
    },
  );

  it("Given a replyTo, when a message is sent, then the body has reply_to", async () => {
    const { fetch, calls } = fakeFetch(ok);

    await sender(fetch).send({ ...message, replyTo: "shop@example.com" });

    expect(body(calls[0] as Call).reply_to).toBe("shop@example.com");
  });

  it("Given an unsubscribeUrl, when a message is sent, then the body headers have List-Unsubscribe and List-Unsubscribe-Post", async () => {
    const { fetch, calls } = fakeFetch(ok);

    await sender(fetch).send({ ...message, unsubscribeUrl: "https://x.test/u/1" });

    expect(body(calls[0] as Call).headers).toEqual({
      "List-Unsubscribe": "<https://x.test/u/1>",
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
  });

  it("Given an idempotencyKey, when a message is sent, then the request has the Idempotency-Key header", async () => {
    const { fetch, calls } = fakeFetch(ok);

    await sender(fetch).send({ ...message, idempotencyKey: "receipt-job-1" });

    expect(header(calls[0] as Call, "idempotency-key")).toBe("receipt-job-1");
  });

  it("Given Resend answers 422, when a message is sent, then it throws EmailSendFailed with reason rejected", async () => {
    const { fetch } = fakeFetch(() => new Response("{}", { status: 422 }));

    const error = await failure(fetch);

    expect(error).toBeInstanceOf(EmailSendFailed);
    expect(error?.reason).toBe("rejected");
  });

  it("Given Resend answers 401, when a message is sent, then it throws EmailSendFailed with reason not_allowed", async () => {
    const { fetch } = fakeFetch(() => new Response("{}", { status: 401 }));

    const error = await failure(fetch);

    expect(error).toBeInstanceOf(EmailSendFailed);
    expect(error?.reason).toBe("not_allowed");
  });

  it.each([429, 500])(
    "Given Resend answers %i, when a message is sent, then it throws EmailSendFailed with reason unavailable",
    async (status) => {
      const { fetch } = fakeFetch(() => new Response("{}", { status }));

      const error = await failure(fetch);

      expect(error).toBeInstanceOf(EmailSendFailed);
      expect(error?.reason).toBe("unavailable");
    },
  );

  it("Given fetch throws or times out, when a message is sent, then it throws EmailSendFailed with reason unavailable", async () => {
    const { fetch } = fakeFetch(() => {
      throw new TypeError("network down");
    });

    const error = await failure(fetch);

    expect(error).toBeInstanceOf(EmailSendFailed);
    expect(error?.reason).toBe("unavailable");
  });

  it("Given Resend answers 200 without an id, when a message is sent, then it throws EmailSendFailed with reason unavailable", async () => {
    const { fetch } = fakeFetch(() => new Response("{}", { status: 200 }));

    const error = await failure(fetch);

    expect(error).toBeInstanceOf(EmailSendFailed);
    expect(error?.reason).toBe("unavailable");
  });

  it("Given any failed send, when the error is read, then its message has no key, address, subject or answer body", async () => {
    const leaky = `{"error":"bad ann@example.com Your receipt ${key}"}`;
    const answers = [
      () => new Response(leaky, { status: 422 }),
      () => new Response(leaky, { status: 500 }),
      () => new Response(leaky, { status: 200 }),
      () => {
        throw new Error(`boom ${key} ann@example.com`);
      },
    ];

    for (const answer of answers) {
      const error = await failure(fakeFetch(answer).fetch);

      expect(error).toBeInstanceOf(EmailSendFailed);
      for (const secret of [key, "ann@example.com", "Your receipt", "bad"]) {
        expect(error?.message).not.toContain(secret);
      }
    }
  });
});

describe("createEmailSender", () => {
  it("Given no EMAIL_ vars, when config loads, then EMAIL_PROVIDER is fake and createEmailSender gives the fake sender", async () => {
    const config = loadConfig(required);

    const result = await createEmailSender(config).send(message);

    expect(config.EMAIL_PROVIDER).toBe("fake");
    expect(result.providerMessageId).toBe("fake-1");
  });

  it("Given a valid resend config and an injected fetch, when createEmailSender is used, then the request goes through that fetch with the config key and sender", async () => {
    const { fetch, calls } = fakeFetch(ok);
    const config = loadConfig({
      ...required,
      EMAIL_PROVIDER: "resend",
      EMAIL_API_KEY: key,
      EMAIL_FROM: from,
      // Required with resend since B125 (unsubscribe links).
      EMAIL_LINK_SECRET: "link-secret-0123456789abcdef-0123456789",
      PUBLIC_API_URL: "https://api.example.com",
      // Required with resend since B327 (feedback to support).
      SUPPORT_EMAIL: "support@jovi.test",
    });

    await createEmailSender(config, { fetch }).send(message);

    expect(calls).toHaveLength(1);
    expect(header(calls[0] as Call, "authorization")).toBe(`Bearer ${key}`);
    expect(body(calls[0] as Call).from).toBe(from);
  });
});

// Spec: agent-os/specs/2026-12-22-2107-invoice-pdf-email
describe("attachments", () => {
  const bytes = new TextEncoder().encode("%PDF-fake");
  const file = (fileName: string, content: Uint8Array = bytes) => ({
    fileName,
    bytes: content,
    mimeType: "application/pdf",
  });

  it("Given a message with a file, when the Resend adapter sends it, then the request has its name, type and base64 bytes; with no file the request is as before", async () => {
    const { fetch, calls } = fakeFetch(ok);

    await sender(fetch).send({ ...message, attachments: [file("invoice-1042.pdf")] });
    await sender(fetch).send(message);

    expect(body(calls[0] as Call).attachments).toEqual([
      {
        filename: "invoice-1042.pdf",
        content_type: "application/pdf",
        content: Buffer.from(bytes).toString("base64"),
      },
    ]);
    expect(body(calls[1] as Call)).toEqual({
      from,
      to: ["ann@example.com"],
      subject: "Your receipt",
      text: "Thanks",
      html: "<p>Thanks</p>",
    });
  });

  it("Given a file name with a slash, quote or line break, or files over 1 MB in all, when any adapter sends it, then it is refused as rejected before a call is made", async () => {
    const { fetch, calls } = fakeFetch(ok);
    const fake = createFakeEmailSender();
    const big = new Uint8Array(600 * 1024);
    const bad = [
      [file("a/b.pdf")],
      [file("a\\b.pdf")],
      [file('a"b.pdf')],
      [file("a\r\nb.pdf")],
      [file("one.pdf", big), file("two.pdf", big)],
    ];

    for (const adapter of [fake, sender(fetch)]) {
      for (const attachments of bad) {
        const error = await adapter.send({ ...message, attachments }).catch((e) => e);

        expect(error).toBeInstanceOf(EmailSendFailed);
        expect(error.reason).toBe("rejected");
      }
    }
    expect(fake.sent).toEqual([]);
    expect(calls).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-23-1647-email-stopped-alert
describe("the emails stopped alert", () => {
  it("Given an EmailSendFailed, when the API logs it as error, then the line has the fields the alert's filter reads", async () => {
    const { fetch } = fakeFetch(() => new Response("{}", { status: 401 }));
    const error = await failure(fetch);
    const lines: string[] = [];

    createLogger("info", {}, (line) => lines.push(line)).error("receipt email failed", {
      error,
      reason: error?.reason,
    });

    // infra/terraform/bootstrap/alerts.tf matches these names.
    expect(JSON.parse(lines[0] ?? "")).toMatchObject({
      severity: "ERROR",
      reason: "not_allowed",
      error: { name: "EmailSendFailed" },
    });
  });
});

// Spec: agent-os/specs/2026-12-23-2047-links-out-of-logs
describe("a 400 or 422 from Resend", () => {
  const refuses = (status: number, text: string) =>
    fakeFetch(() =>
      Response.json({ statusCode: status, name: "validation_error", message: text }, { status }),
    ).fetch;

  it.each([400, 422])(
    "Given Resend answers %i naming the `to` field, when an email is sent, then the reason is `rejected`",
    async (status) => {
      const text = "Invalid `to` field. The email address needs to follow the right format.";

      const error = await failure(refuses(status, text));

      expect(error).toBeInstanceOf(EmailSendFailed);
      expect(error).toMatchObject({ reason: "rejected", status });
    },
  );

  // Each text also has a plain "to": only the quoted field name counts.
  it.each([
    [400, "Invalid `from` field. The email address needs to follow the right format."],
    [422, "Invalid `from` field. The email address needs to follow the right format."],
    [422, "Invalid `reply_to` field. It needs to be an email address."],
    [422, "Missing `subject` field. Add one to send."],
    [400, "Something else went wrong. Talk to support."],
  ])(
    "Given Resend answers %i naming `from` or anything else (%s), when an email is sent, then the reason is `not_allowed`, so the alert fires, and the error does not hold the message",
    async (status, text) => {
      const error = await failure(refuses(status, text));

      expect(error).toBeInstanceOf(EmailSendFailed);
      expect(error).toMatchObject({ reason: "not_allowed", status });
      expect(error?.cause).toBeUndefined();
      expect(`${error?.stack} ${JSON.stringify(error)}`).not.toContain(text);
    },
  );

  it.each([
    [
      400,
      "a page that is not JSON",
      () => new Response("<html>bad gateway</html>", { status: 400 }),
    ],
    [422, "an empty body", () => new Response("", { status: 422 })],
    [
      422,
      "a body that breaks off",
      () =>
        new Response(new ReadableStream({ start: (c) => c.error(new Error("cut")) }), {
          status: 422,
        }),
    ],
  ])(
    "Given Resend answers %i with %s, when an email is sent, then the reason is `not_allowed`, so the alert fires",
    async (status, _, answer) => {
      const error = await failure(fakeFetch(answer).fetch);

      expect(error).toBeInstanceOf(EmailSendFailed);
      expect(error).toMatchObject({ reason: "not_allowed", status });
    },
  );
});

// B526. Spec: agent-os/specs/2026-12-24-0430-email-cap-fair
describe("a 429 from Resend", () => {
  const TEXT = "You have reached your sending quota for ann@example.com.";
  const tooMany = (name: string) =>
    fakeFetch(() => Response.json({ statusCode: 429, name, message: TEXT }, { status: 429 })).fetch;

  it.each(["daily_quota_exceeded", "monthly_quota_exceeded"])(
    "Given Resend answers 429 `daily_quota_exceeded` or `monthly_quota_exceeded`, when a message is sent, then the reason is `quota` and the error does not hold the answer's text (%s)",
    async (name) => {
      const error = await failure(tooMany(name));

      expect(error).toBeInstanceOf(EmailSendFailed);
      expect(error).toMatchObject({ reason: "quota", status: 429 });
      expect(error?.cause).toBeUndefined();
      expect(`${error?.stack} ${JSON.stringify(error)}`).not.toContain(TEXT);
    },
  );

  it("Given Resend answers 429 `rate_limit_exceeded`, another name, or an answer that is not JSON, when a message is sent, then the reason is `unavailable`", async () => {
    const notJson = fakeFetch(() => new Response("<html>slow down</html>", { status: 429 })).fetch;
    const others = [tooMany("rate_limit_exceeded"), tooMany("something_else"), notJson];

    const reasons = [];
    for (const fetch of others) reasons.push((await failure(fetch))?.reason);
    // A quota name is told apart, so `unavailable` above is a choice and not the only answer.
    const quota = (await failure(tooMany("daily_quota_exceeded")))?.reason;

    expect(reasons).toEqual(["unavailable", "unavailable", "unavailable"]);
    expect(quota).toBe("quota");
  });
});

// B722. Spec: agent-os/specs/2026-12-26-1300-customer-reply-address
describe("a 409 from Resend", () => {
  const conflict = (name: string) =>
    fakeFetch(() => Response.json({ statusCode: 409, name, message: "no" }, { status: 409 })).fetch;

  it("Given Resend answers 409 `invalid_idempotent_request`, when an email is sent, then it throws reason `already_sent`", async () => {
    const error = await failure(conflict("invalid_idempotent_request"));

    expect(error).toBeInstanceOf(EmailSendFailed);
    expect(error).toMatchObject({ reason: "already_sent", status: 409 });
  });

  it("Given Resend answers 409 `concurrent_idempotent_requests`, another name or no JSON, then the reason is `unavailable`", async () => {
    const notJson = fakeFetch(() => new Response("<html>busy</html>", { status: 409 })).fetch;
    const others = [
      conflict("concurrent_idempotent_requests"),
      conflict("something_else"),
      notJson,
    ];

    const reasons = [];
    for (const fetch of others) reasons.push((await failure(fetch))?.reason);

    expect(reasons).toEqual(["unavailable", "unavailable", "unavailable"]);
  });
});

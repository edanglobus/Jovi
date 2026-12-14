import { describe, expect, it } from "vitest";
import { loadConfig } from "../../platform/config";
import { createEmailSender, createFakeEmailSender, EmailSendFailed } from "./index";
import { createResendEmailSender } from "./resend";

const required = { TRUSTED_PROXY_COUNT: "1", LIMITS_HMAC_SECRET: "l".repeat(32) };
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
    });

    await createEmailSender(config, { fetch }).send(message);

    expect(calls).toHaveLength(1);
    expect(header(calls[0] as Call, "authorization")).toBe(`Bearer ${key}`);
    expect(body(calls[0] as Call).from).toBe(from);
  });
});

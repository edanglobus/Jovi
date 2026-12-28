// Spec: agent-os/specs/2026-12-22-1500-real-push (B73). Fake fetch: no real call, no real key.
import { inspect } from "node:util";
import { notificationCategories, pushChannelOf, pushChannels } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { loadConfig } from "../../platform/config";
import { createLogger } from "../../platform/logger";
import { createPushSender, type PushMessage, PushSendFailed } from "./index";

const ACCESS_TOKEN = "expo-access-token-0123456789";
const PHONE = "ExponentPushToken[phone-aaaaaaaa]";
const TABLET = "ExpoPushToken[tablet-bbbbbbbb]";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const NOTIFICATION = "0193b6a0-7c00-7000-8000-0000000000d1";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";

const config = (publicUrl?: string) =>
  loadConfig({
    ...(publicUrl ? { PUBLIC_API_URL: publicUrl } : {}),
    TRUSTED_PROXY_COUNT: "1",
    LIMITS_HMAC_SECRET: "l".repeat(32),
    RESERVED_NAMES_HMAC_SECRET: "r".repeat(32),
    PUSH_PROVIDER: "expo",
    EXPO_ACCESS_TOKEN: ACCESS_TOKEN,
  });

const message = (changes: Partial<PushMessage> = {}): PushMessage => ({
  userId: ANN,
  businessId: BUSINESS,
  notificationId: NOTIFICATION,
  category: "job_offer",
  jobId: JOB,
  text: { title: "New job offer", body: "Lockout · Brooklyn" },
  ...changes,
});

type Call = { url: string; init: RequestInit };
type Sent = Record<string, unknown> & { to: string };

const okTickets = (count: number) =>
  new Response(JSON.stringify({ data: Array(count).fill({ status: "ok", id: "t" }) }));

/** A sender over fake devices and a fake fetch; `answer` replaces Expo's answer. */
function setup({
  tokens = [PHONE, TABLET],
  answer,
  keepFails = false,
  publicUrl,
}: {
  tokens?: string[];
  answer?: () => Response | Promise<Response>;
  keepFails?: boolean;
  publicUrl?: string;
} = {}) {
  const calls: Call[] = [];
  const asked: string[] = [];
  const forgotten: string[] = [];
  const kept: { notificationId: string; tickets: { ticketId: string; token: string }[] }[] = [];
  const steps: string[] = [];
  const devices = {
    tokensOf: async (userId: string) => {
      asked.push(userId);
      return tokens.filter((token) => !forgotten.includes(token));
    },
    forget: async (gone: string[]) => {
      steps.push("forget");
      forgotten.push(...gone);
    },
    keepTickets: async (notificationId: string, tickets: { ticketId: string; token: string }[]) => {
      steps.push("keep");
      if (keepFails) throw new Error(`insert failed for ${tickets.map((t) => t.token).join(",")}`);
      kept.push({ notificationId, tickets });
    },
  };
  const fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return answer ? answer() : okTickets(tokens.length);
  }) as typeof globalThis.fetch;
  const lines: string[] = [];
  const logger = createLogger("info", {}, (line) => lines.push(line));
  const sender = createPushSender(config(publicUrl), { devices, logger, fetch });
  const sentMessages = (call = 0) => JSON.parse(String(calls[call]?.init.body)) as Sent[];
  return { sender, calls, asked, forgotten, kept, steps, sentMessages, lines };
}

describe("Expo push sender", () => {
  it("Given a person with 2 tokens, when a push is sent to them, then one request goes to Expo's send url with the access token as Bearer and one message per token", async () => {
    const { sender, calls, asked, sentMessages } = setup();

    await sender.send(message());

    expect(asked).toEqual([ANN]);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe("https://exp.host/--/api/v2/push/send");
    expect(calls[0]?.init.method).toBe("POST");
    const headers = new Headers(calls[0]?.init.headers);
    expect(headers.get("authorization")).toBe(`Bearer ${ACCESS_TOKEN}`);
    expect(headers.get("content-type")).toBe("application/json");
    expect(calls[0]?.init.signal).toBeInstanceOf(AbortSignal);
    expect(sentMessages().map((sent) => sent.to)).toEqual([PHONE, TABLET]);
  });

  it("Given a person with no token, when a push is sent to them, then no request goes to Expo and the send succeeds", async () => {
    const { sender, calls } = setup({ tokens: [] });

    await expect(sender.send(message())).resolves.toBeUndefined();

    expect(calls).toEqual([]);
  });

  it("Given a push with text, when it is sent, then each message has that title and body, sound default and data with notificationId, category, jobId, businessId and userId (B361)", async () => {
    const { sender, sentMessages } = setup();

    await sender.send(message());

    expect(sentMessages()).toHaveLength(2);
    for (const sent of sentMessages()) {
      expect(sent).toMatchObject({
        title: "New job offer",
        body: "Lockout · Brooklyn",
        sound: "default",
      });
      expect(sent.data).toEqual({
        notificationId: NOTIFICATION,
        category: "job_offer",
        jobId: JOB,
        businessId: BUSINESS,
        userId: ANN,
      });
    }
  });

  // Spec: agent-os/specs/2026-12-27-2050-notice-facts (B886)
  it("Given a push with a line and no title, when it is sent, then the title is the category's words", async () => {
    const { sender, sentMessages } = setup();

    await sender.send({
      ...message(),
      category: "job_taken",
      text: { body: "Rekey · Austin · Dana" },
    });

    expect(sentMessages()[0]).toMatchObject({
      title: "A tech took the job",
      body: "Rekey · Austin · Dana",
    });
  });

  it("Given a push with text null, when it is sent, then the title says what happened (as the app's list does), the body what it means, and neither names a customer or an amount", async () => {
    // The same English as notifications.says.* in apps/mobile/src/i18n/en.ts.
    const titles = {
      job_offer: "You have a new job offer",
      job_reminder: "Your next job starts soon",
      job_changed: "New, changed or canceled job",
      week_closed: "You're settled up with the business",
      fix_answered: "Your fix request has an answer",
      offer_canceled: "That job is no longer available",
      job_taken: "A tech took the job",
      job_not_taken: "Nobody took the job yet",
      job_handed_back: "A tech gave a job back",
      fix_requested: "A tech asked you to check a job",
      job_closed: "A job is done",
      job_stuck: "On the way for an hour",
      job_added: "A tech added a job",
      invoice_email_failed: "An invoice didn't reach the customer",
      estimate_email_failed: "An estimate didn't reach the customer",
      evening_summary: "How today went",
      estimate_approved: "The customer approved the estimate",
      estimate_declined: "The customer declined the estimate",
      new_device_login: "New log in on another device",
      export_ready: "Your Excel file is ready",
    };
    const { sender, sentMessages } = setup({ tokens: [PHONE] });

    for (const category of notificationCategories) {
      await sender.send(message({ category, text: null }));
    }

    const sent = notificationCategories.map((category, i) => [category, sentMessages(i)[0]]);
    expect(sent).toMatchObject(
      notificationCategories.map((category) => [category, { title: titles[category] }]),
    );
    for (const [category, push] of sent as [string, Sent][]) {
      expect(String(push.body).length, category).toBeGreaterThan(10);
      expect(`${push.title} ${push.body}`, category).not.toMatch(/[$\d]/);
    }
  });

  // B451. Spec: agent-os/specs/2026-12-23-0321-invoice-email-failed
  it('Given a push of `invoice_email_failed`, when it is sent, then its title is "An invoice didn\'t reach the customer"', async () => {
    const { sender, sentMessages } = setup({ tokens: [PHONE] });

    await sender.send(message({ category: "invoice_email_failed", text: null }));

    expect(sentMessages()).toMatchObject([
      {
        title: "An invoice didn't reach the customer",
        body: "Check the email address and send it again.",
        channelId: "jobs",
      },
    ]);
  });

  // B532. Spec: agent-os/specs/2026-12-23-2155-estimate-email-failed
  it('Given an `estimate_email_failed` notice, when it shows as a push, then it says "An estimate didn\'t reach the customer"', async () => {
    const { sender, sentMessages } = setup({ tokens: [PHONE] });

    await sender.send(message({ category: "estimate_email_failed", text: null }));

    expect(sentMessages()).toMatchObject([
      {
        title: "An estimate didn't reach the customer",
        body: "Check the email address and send it again.",
        channelId: "jobs",
      },
    ]);
  });

  // B333. Spec: agent-os/specs/2026-12-23-1332-estimate-approve-page
  it('Given each kind on push, when it is sent, then its title reads "The customer approved the estimate" or "The customer declined the estimate", with no amount', async () => {
    const { sender, sentMessages } = setup({ tokens: [PHONE] });

    await sender.send(message({ category: "estimate_approved", text: null }));
    await sender.send(message({ category: "estimate_declined", text: null }));

    expect([sentMessages(0), sentMessages(1)]).toMatchObject([
      [
        {
          title: "The customer approved the estimate",
          body: "The job can go ahead.",
          channelId: "jobs",
        },
      ],
      [
        {
          title: "The customer declined the estimate",
          body: "A call may still help.",
          channelId: "jobs",
        },
      ],
    ]);
  });

  it("Given a job_offer push, when it is sent, then each message has interruptionLevel time-sensitive, priority high and channelId job_offers", async () => {
    const { sender, sentMessages } = setup();

    await sender.send(message());

    expect(sentMessages()).toHaveLength(2);
    for (const sent of sentMessages()) {
      expect(sent).toMatchObject({
        interruptionLevel: "time-sensitive",
        priority: "high",
        channelId: "job_offers",
      });
    }
  });

  it("Given a push of any other category, when it is sent, then interruptionLevel is active, priority default and channelId is that category's channel from pushChannelOf", async () => {
    const others = notificationCategories.filter((category) => category !== "job_offer");
    const { sender, sentMessages } = setup({ tokens: [PHONE] });

    for (const category of others) await sender.send(message({ category }));

    expect(others.map((_, i) => sentMessages(i)[0])).toMatchObject(
      others.map((category) => ({
        interruptionLevel: "active",
        priority: "default",
        channelId: pushChannelOf[category],
      })),
    );
  });

  it("Given Expo answers a ticket with DeviceNotRegistered for one token, when the send ends, then that token is forgotten and the other stays", async () => {
    const tickets = [
      { status: "error", message: "gone", details: { error: "DeviceNotRegistered" } },
      { status: "ok", id: "t-2" },
    ];
    const { sender, forgotten } = setup({
      answer: () => new Response(JSON.stringify({ data: tickets })),
    });

    await sender.send(message());

    expect(forgotten).toEqual([PHONE]);
  });

  const failure = async (sending: Promise<void>) =>
    sending.then(
      () => undefined,
      (thrown: unknown) => thrown,
    );
  const noSecrets = (error: unknown) => {
    const written = inspect(error, { depth: 5 });
    for (const secret of [PHONE, TABLET, ACCESS_TOKEN, "New job offer", "Lockout", "echo"]) {
      expect(written).not.toContain(secret);
    }
  };

  it("Given Expo answers a ticket with an error other than DeviceNotRegistered, when the send ends, then gone tokens are forgotten first and the push fails unavailable, holding no ticket message or token", async () => {
    const tickets = [
      { status: "error", message: `gone ${PHONE}`, details: { error: "DeviceNotRegistered" } },
      { status: "error", message: `echo ${TABLET}`, details: { error: "MessageRateExceeded" } },
    ];
    const { sender, forgotten } = setup({
      answer: () => new Response(JSON.stringify({ data: tickets })),
    });

    const error = await failure(sender.send(message()));

    expect(forgotten).toEqual([PHONE]);
    expect(error).toBeInstanceOf(PushSendFailed);
    expect(error).toMatchObject({ reason: "unavailable" });
    noSecrets(error);
  });

  it("Given Expo answers fewer tickets than tokens, when the send ends, then the push fails unavailable", async () => {
    const { sender, forgotten } = setup({ answer: () => okTickets(1) });

    const error = await failure(sender.send(message()));

    expect(forgotten).toEqual([]);
    expect(error).toBeInstanceOf(PushSendFailed);
    expect(error).toMatchObject({ reason: "unavailable" });
  });

  const down = (name: string) => () => Promise.reject(new DOMException("down", name));
  const status = (code: number) => () =>
    // Expo may echo what was sent: none of it may reach the error.
    new Response(`${PHONE} New job offer Lockout · Brooklyn`, { status: code });

  it.each([
    ["400", status(400), "rejected"],
    ["413", status(413), "rejected"],
    ["422", status(422), "rejected"],
    ["401", status(401), "not_allowed"],
    ["403", status(403), "not_allowed"],
    ["429", status(429), "unavailable"],
    ["500", status(500), "unavailable"],
    ["503", status(503), "unavailable"],
    ["a network failure", down("NetworkError"), "unavailable"],
    ["a timeout", down("TimeoutError"), "unavailable"],
    ["a bad answer", () => new Response("not json"), "unavailable"],
  ] as const)(
    "Given Expo answers 400, 401 or 403, 429 or 5xx, or the network fails or times out, when a push is sent, then it fails with rejected, not_allowed or unavailable, and the error holds no token, title or body: %s",
    async (_, answer, reason) => {
      const { sender } = setup({ answer });

      const error = await sender.send(message()).then(
        () => undefined,
        (thrown: unknown) => thrown,
      );

      expect(error).toBeInstanceOf(PushSendFailed);
      expect(error).toMatchObject({ reason });
      const written = inspect(error, { depth: 5 });
      for (const secret of [PHONE, TABLET, ACCESS_TOKEN, "New job offer", "Lockout"]) {
        expect(written).not.toContain(secret);
      }
    },
  );
});

// Spec: agent-os/specs/2026-12-22-1603-push-receipts (B360), "Keep tickets on send".
describe("Expo push sender keeps tickets", () => {
  const tickets =
    (...list: unknown[]) =>
    () =>
      new Response(JSON.stringify({ data: list }));
  const failure = async (sending: Promise<void>) =>
    sending.then(
      () => undefined,
      (thrown: unknown) => thrown,
    );

  it("Given a push to a person with 2 tokens, when Expo answers 2 ok tickets with ids, then both tickets are kept with the notification's business and their token", async () => {
    const { sender, kept } = setup({
      answer: tickets(
        { status: "ok", id: "ticket-phone-1" },
        { status: "ok", id: "ticket-tablet-2" },
      ),
    });

    await sender.send(message());

    expect(kept).toEqual([
      {
        notificationId: NOTIFICATION,
        tickets: [
          { ticketId: "ticket-phone-1", token: PHONE },
          { ticketId: "ticket-tablet-2", token: TABLET },
        ],
      },
    ]);
  });

  it("Given Expo answers one ok ticket and one `DeviceNotRegistered`, when the send ends, then only the ok ticket is kept and the gone token is forgotten", async () => {
    const { sender, kept, forgotten, steps } = setup({
      answer: tickets(
        { status: "error", message: "gone", details: { error: "DeviceNotRegistered" } },
        { status: "ok", id: "ticket-tablet-2" },
      ),
    });

    await sender.send(message());

    expect(kept).toEqual([
      { notificationId: NOTIFICATION, tickets: [{ ticketId: "ticket-tablet-2", token: TABLET }] },
    ]);
    expect(forgotten).toEqual([PHONE]);
    expect(steps).toEqual(["keep", "forget"]);
  });

  it("Given Expo answers an ok ticket and another error, when the send ends, then the ok ticket is kept before the push fails `unavailable`", async () => {
    const { sender, kept, steps } = setup({
      answer: tickets(
        { status: "ok", id: "ticket-phone-1" },
        { status: "error", message: "slow down", details: { error: "MessageRateExceeded" } },
      ),
    });

    const error = await failure(sender.send(message()));

    expect(kept).toEqual([
      { notificationId: NOTIFICATION, tickets: [{ ticketId: "ticket-phone-1", token: PHONE }] },
    ]);
    expect(steps).toEqual(["keep"]);
    expect(error).toBeInstanceOf(PushSendFailed);
    expect(error).toMatchObject({ reason: "unavailable" });
  });

  it("Given keeping the tickets fails after Expo took the push, when the send ends, then it succeeds (no second push from a retry) and one error line has the notification id and count, never a token", async () => {
    const { sender, calls, lines } = setup({ keepFails: true });

    await expect(sender.send(message())).resolves.toBeUndefined();

    expect(calls).toHaveLength(1);
    expect(lines).toHaveLength(1);
    expect(JSON.parse(String(lines[0]))).toMatchObject({
      severity: "ERROR",
      message: "push tickets not kept",
      notificationId: NOTIFICATION,
      tickets: 2,
    });
    expect(lines[0]).not.toContain(PHONE);
    expect(lines[0]).not.toContain(TABLET);
  });

  it.each([
    [
      "no ok ticket",
      tickets(
        { status: "error", message: "gone", details: { error: "DeviceNotRegistered" } },
        { status: "error", message: "gone", details: { error: "DeviceNotRegistered" } },
      ),
      [],
    ],
    ["ok tickets with no id", tickets({ status: "ok" }, { status: "ok", id: null }), []],
    [
      "ok tickets with a bad id (not a string, empty, over 100 characters)",
      tickets({ status: "ok", id: 42 }, { status: "ok", id: "" }),
      [],
    ],
    [
      "one good id and one id over 100 characters",
      tickets({ status: "ok", id: "ticket-phone-1" }, { status: "ok", id: "x".repeat(101) }),
      [{ notificationId: NOTIFICATION, tickets: [{ ticketId: "ticket-phone-1", token: PHONE }] }],
    ],
  ] as const)(
    "Given Expo answers no ok ticket, or an ok ticket with no id or a bad id, when the send ends, then nothing is kept for it (%s)",
    async (_, answer, expected) => {
      const { sender, kept } = setup({ answer });

      await sender.send(message());

      expect(kept).toEqual(expected);
    },
  );
});

// Spec: agent-os/specs/2026-12-22-1130-offer-push-buttons (B361), "The push (API)".
describe("offer push buttons payload", () => {
  const others = notificationCategories.filter((category) => category !== "job_offer");

  it("Given a `job_offer` push, when it is sent, then each message has `categoryId` `job_offer`", async () => {
    const { sender, sentMessages } = setup();

    await sender.send(message());

    expect(sentMessages().map((sent) => sent.categoryId)).toEqual(["job_offer", "job_offer"]);
  });

  it("Given a push of any other category, when it is sent, then it has no `categoryId`", async () => {
    const { sender, sentMessages } = setup({ tokens: [PHONE] });

    await sender.send(message());
    for (const category of others) await sender.send(message({ category }));

    // The offer first: without it this would also hold when no push has a categoryId.
    expect(sentMessages(0)[0]).toHaveProperty("categoryId");
    for (const [i] of others.entries()) {
      expect(sentMessages(i + 1)[0]).not.toHaveProperty("categoryId");
    }
  });

  it("Given any push, when it is sent, then `data` has `notificationId`, `category`, `jobId`, `businessId` and `userId`, and nothing else", async () => {
    const { sender, sentMessages } = setup({ tokens: [PHONE] });

    for (const category of notificationCategories) await sender.send(message({ category }));
    await sender.send(message({ category: "evening_summary", jobId: null }));

    const ids = { notificationId: NOTIFICATION, businessId: BUSINESS, userId: ANN };
    const data = notificationCategories.map((_, i) => sentMessages(i)[0]?.data);
    expect(data).toEqual(
      notificationCategories.map((category) => ({ ...ids, category, jobId: JOB })),
    );
    expect(sentMessages(notificationCategories.length)[0]?.data).toEqual({
      ...ids,
      category: "evening_summary",
      jobId: null,
    });
  });
});

// Spec: agent-os/specs/2026-12-23-1555-bax-character (B547).
describe("mascot's face", () => {
  const faces: Record<string, string> = {
    job_offer: "face",
    job_closed: "face-happy",
    week_closed: "face",
  };

  it("Given a new job, a closed job or a closed week, when its push is sent, then the mascot's face is its picture; every other notice has none", async () => {
    const { sender, sentMessages } = setup({
      tokens: [PHONE],
      publicUrl: "https://app.example.com",
    });

    for (const category of notificationCategories) await sender.send(message({ category }));

    for (const [i, category] of notificationCategories.entries()) {
      const face = faces[category];
      expect(sentMessages(i)[0]?.richContent, category).toEqual(
        face && { image: `https://app.example.com/mascot/${face}.jpg` },
      );
    }
  });

  it("Given no public web address, when a new job's push is sent, then it has no picture", async () => {
    const { sender, sentMessages } = setup({ tokens: [PHONE] });

    await sender.send(message());

    expect(sentMessages()[0]).not.toHaveProperty("richContent");
  });
});

describe("push channels", () => {
  it("Given the push channels, when the phone and API read pushChannels and pushChannelOf, then every category has one channel and job_offer alone is in job_offers", () => {
    const mapped = Object.keys(pushChannelOf);
    const inOffers = notificationCategories.filter((c) => pushChannelOf[c] === "job_offers");

    expect(mapped.sort()).toEqual([...notificationCategories].sort());
    for (const category of notificationCategories) {
      expect(Object.keys(pushChannels)).toContain(pushChannelOf[category]);
    }
    expect(inOffers).toEqual(["job_offer"]);
  });
});

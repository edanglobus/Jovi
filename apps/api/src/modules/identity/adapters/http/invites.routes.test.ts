import { createHash } from "node:crypto";
import { type ApiError, INVITE_DAYS } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { type AppDeps, createApp } from "../../../../app";
import {
  createFakeEmailSender,
  type EmailSender,
  EmailSendFailed,
} from "../../../../integrations/email";
import { createFakeSmsProvider } from "../../../../integrations/sms";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger, type Logger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { createMemoryRateLimits } from "../../../../platform/rate-limit";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const TIA = "0193b6a0-7c00-7000-8000-0000000000c1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const TOKEN = "t".repeat(43);
const NOW = Date.parse("2026-12-13T20:00:00Z");
const DAYS = INVITE_DAYS * 24 * 3600 * 1000;

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["team.manage", "job.create"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept"] } },
  tia: { userId: TIA, businesses: {} },
};
const keyPro = {
  id: BUSINESS,
  name: "Key Pro",
  time_zone: "America/New_York",
  default_tech_percent: 35,
};

/** A database that answers like identity.create_invite and identity.join_invite. */
function setup(
  join: "joined" | "expired" | "not_found" = "joined",
  member = false,
  deps: Partial<AppDeps> = {},
) {
  const db = createFakeDb((text, params) => {
    if (text.includes("create_invite")) {
      if (member) return [{ answer: { outcome: "already_member" } }];
      const [business_id, channel, phone, email, name, percent] = params;
      const invite = {
        id: "0193b6a0-7c00-7000-8000-0000000000f1",
        business_id,
        phone,
        email,
        channel,
        name,
        tech_percent: percent ?? 35,
        expires_at: new Date(NOW + DAYS).toISOString().replace("Z", "+00:00"),
      };
      return [{ answer: { outcome: "created", invite, business_name: "Key Pro" } }];
    }
    if (join === "joined") return [{ answer: { outcome: "joined", business: keyPro } }];
    return [{ answer: { outcome: join } }];
  });
  const verifyToken = async (token: string): Promise<Caller> => {
    // "u<n>" is one more person with no business yet (for the rate limit tests).
    const caller =
      callers[token] ?? (token.startsWith("u") ? { userId: token, businesses: {} } : undefined);
    if (!caller) throw new Error("unknown test token");
    return caller;
  };
  const warns: { message: string; fields: Record<string, unknown> | undefined }[] = [];
  const quiet = createLogger("fatal");
  const logger: Logger = {
    ...quiet,
    warn: (message, fields) => warns.push({ message, fields }),
    child: () => logger,
  };
  const app = createApp({
    logger,
    errorReporter: createFakeErrorReporter(),
    verifyToken,
    db,
    ...deps,
  });
  const post = (
    path: string,
    payload: unknown,
    token: string | null,
    extra: Record<string, string> = {},
  ) =>
    app.request(path, {
      method: "POST",
      headers: {
        ...extra,
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    });
  return { post, db, warns };
}

const invite = { businessId: BUSINESS, phone: "(555) 123-4567", name: "Tia" };
const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("POST /v1/invites", () => {
  it('given an owner, when they post an invite with a phone typed as "(555) 123-4567", then they get 201 with the invite (phone "+15551234567", expiry in 7 days) and a token', async () => {
    const { post, db } = setup();
    const response = await post("/v1/invites", invite, "olive");
    const answer = (await response.json()) as {
      invite: { phone: string; expiresAt: string; techPercent: number };
      token: string;
    };

    expect(response.status).toBe(201);
    expect(answer.invite).toMatchObject({ phone: "+15551234567", name: "Tia", techPercent: 35 });
    expect(Date.parse(answer.invite.expiresAt) - NOW).toBe(DAYS);
    expect(answer.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(db.calls[0]?.userId).toBe(OLIVE);
    expect(db.calls[0]?.params).not.toContain(answer.token);
  });

  it("given a phone that is not a phone, or a percent above 100, when the invite is posted, then the answer is 400", async () => {
    const { post, db } = setup();
    expect((await post("/v1/invites", { ...invite, phone: "12" }, "olive")).status).toBe(400);
    expect((await post("/v1/invites", { ...invite, techPercent: 101 }, "olive")).status).toBe(400);
    expect(db.calls).toEqual([]);
  });

  it("given a tech, when they post an invite, then the answer is 403", async () => {
    const { post, db } = setup();
    const response = await post("/v1/invites", invite, "ann");
    expect(response.status).toBe(403);
    expect(db.calls).toEqual([]);
  });

  it("given a business the caller is not in, when they post an invite for it, then the answer is 404", async () => {
    const { post, db } = setup();
    const response = await post("/v1/invites", { ...invite, businessId: OTHER_BUSINESS }, "olive");
    expect(response.status).toBe(404);
    expect(db.calls).toEqual([]);
  });

  it("given a phone that is already an active member, when the invite is posted, then the answer is 409 already_member", async () => {
    const { post } = setup("joined", true);
    const response = await post("/v1/invites", invite, "olive");
    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("already_member");
  });
});

// B477. Spec: agent-os/specs/2026-12-22-2345-invite-channels (API)
describe("POST /v1/invites by text, WhatsApp or email", () => {
  const links = { secret: "s".repeat(32), publicApiUrl: "https://app.example.com" };
  const byEmail = (email = "Tia@Example.com") => ({
    businessId: BUSINESS,
    name: "Tia",
    channel: "email",
    email,
  });

  it("Given an owner, when they invite with channel `email`, then one email goes to the lower case address with the https link from config, and `emailSent` is true", async () => {
    const email = createFakeEmailSender();
    const { post } = setup("joined", false, { email, emailLinks: links });

    const response = await post("/v1/invites", byEmail(), "olive");
    const answer = (await response.json()) as { token: string; link: string; emailSent: boolean };

    expect(response.status).toBe(201);
    expect(answer.link).toBe(`https://app.example.com/join#t=${answer.token}`);
    expect(answer.emailSent).toBe(true);
    expect(email.sent).toHaveLength(1);
    expect(email.sent[0]).toMatchObject({ to: "tia@example.com", senderName: "Key Pro" });
    expect(email.sent[0]?.text).toContain(answer.link);
  });

  it("Given channel `text` or `whatsapp` with a phone, when the invite is made, then no email or SMS is sent and the answer has the https link", async () => {
    const sms = createFakeSmsProvider();
    const email = createFakeEmailSender();
    const { post } = setup("joined", false, { sms, email, emailLinks: links });

    for (const channel of ["text", "whatsapp"]) {
      const response = await post("/v1/invites", { ...invite, channel }, "olive");
      const answer = (await response.json()) as { link: string; invite: { channel: string } };
      expect(response.status).toBe(201);
      expect(answer.link).toMatch(/^https:\/\/app\.example\.com\/join#t=/);
      expect(answer.invite.channel).toBe(channel);
      expect(answer).not.toHaveProperty("emailSent");
    }
    expect([...sms.sent, ...email.sent]).toEqual([]);
  });

  it("Given a channel without its contact, both contacts, or a wrong email, when it is posted, then the answer is 400 and nothing is saved or sent", async () => {
    const email = createFakeEmailSender();
    const { post, db } = setup("joined", false, { email });
    const { phone, ...noPhone } = invite;
    const bodies = [
      noPhone,
      { ...noPhone, email: "tia@example.com" },
      { ...noPhone, channel: "text" },
      { ...noPhone, channel: "whatsapp", email: "tia@example.com" },
      { ...noPhone, channel: "email" },
      { ...noPhone, channel: "email", phone },
      { ...byEmail(), phone },
      byEmail("not an email"),
      { ...invite, channel: "fax" },
    ];

    for (const body of bodies) expect((await post("/v1/invites", body, "olive")).status).toBe(400);
    expect(db.calls).toEqual([]);
    expect(email.sent).toEqual([]);
  });

  it("Given 3 invite emails to one address in a day, when one more is asked, then the answer is 429, nothing is sent, and another address still works", async () => {
    const email = createFakeEmailSender();
    const { post, warns } = setup("joined", false, { email });
    for (let n = 0; n < 3; n++)
      expect((await post("/v1/invites", byEmail(), "olive")).status).toBe(201);

    const fourth = await post("/v1/invites", byEmail("tia@example.com"), "olive");

    expect(fourth.status).toBe(429);
    expect((await errorOf(fourth)).code).toBe("rate_limited");
    expect(Number(fourth.headers.get("retry-after"))).toBeGreaterThan(60 * 60);
    expect(email.sent).toHaveLength(3);
    expect(JSON.stringify(warns)).not.toMatch(/tia/i);
    expect((await post("/v1/invites", byEmail("ted@example.com"), "olive")).status).toBe(201);
  });

  it("Given 20 invite emails from a business in a day, when one more is asked, then the answer is 429, and a text invite still works", async () => {
    const email = createFakeEmailSender();
    const { post } = setup("joined", false, { email });
    for (let n = 0; n < 20; n++)
      expect((await post("/v1/invites", byEmail(`t${n}@example.com`), "olive")).status).toBe(201);

    expect((await post("/v1/invites", byEmail("last@example.com"), "olive")).status).toBe(429);
    expect(email.sent).toHaveLength(20);
    expect((await post("/v1/invites", invite, "olive")).status).toBe(201);
  });
});

// B555. Spec: agent-os/specs/2026-12-23-2047-links-out-of-logs
describe("The safe reason of a failed invite email", () => {
  const EMAIL = "tia@example.com";
  const VENDOR_TEXT = `mailbox ${EMAIL} refused`;
  const fromPort = (reason: "rejected" | "not_allowed" | "unavailable") =>
    Object.assign(new EmailSendFailed(reason, 422), { message: VENDOR_TEXT });

  it.each([
    { from: "rejected", error: fromPort("rejected"), reason: "rejected" },
    { from: "not_allowed", error: fromPort("not_allowed"), reason: "not_allowed" },
    { from: "unavailable", error: fromPort("unavailable"), reason: "unavailable" },
    { from: "no port", error: new Error(VENDOR_TEXT), reason: "failed" },
  ])(
    "Given an invite email that fails with $from, when the log and the report are read, then the line has reason `$reason` and neither holds the address, the link or the vendor's text",
    async ({ error, reason }) => {
      // Keeps the raw fields: the real logger would scrub an address, and hide a leak from the test.
      const lines: { message: string; fields: Record<string, unknown> | undefined }[] = [];
      const write = (message: string, fields?: Record<string, unknown>) => {
        lines.push({ message, fields });
      };
      const logger: Logger = {
        debug: write,
        info: write,
        warn: write,
        error: write,
        fatal: write,
        child: () => logger,
      };
      const errorReporter = createFakeErrorReporter();
      const email: EmailSender = {
        async send() {
          throw error;
        },
      };
      const emailLinks = { secret: "s".repeat(32), publicApiUrl: "https://app.example.com" };
      const { post } = setup("joined", false, { email, emailLinks, logger, errorReporter });

      const response = await post(
        "/v1/invites",
        { businessId: BUSINESS, name: "Tia", channel: "email", email: EMAIL },
        "olive",
      );

      const answer = (await response.json()) as { token: string; emailSent: boolean };
      expect(response.status).toBe(201);
      expect(answer.emailSent).toBe(false);
      const failed = lines.filter((line) => line.message === "invite_email_send_failed");
      expect(failed).toHaveLength(1);
      expect(failed[0]?.fields).toMatchObject({ reason });
      expect(errorReporter.captured).toHaveLength(1);
      const captured = errorReporter.captured.flatMap((a) => [String(a.error), a]);
      const written = JSON.stringify([lines, captured]);
      for (const raw of [EMAIL, "mailbox", answer.token, "/join#"])
        expect(written).not.toContain(raw);
    },
  );
});

// B313. Spec: agent-os/specs/2026-12-21-0900-invite-and-own-business-tests
describe("POST /v1/invites sends nothing", () => {
  it("Given `POST /v1/invites`, when it answers, then the API sends no SMS and no email", async () => {
    const sms = createFakeSmsProvider();
    const email = createFakeEmailSender();
    const { post, db } = setup("joined", false, { sms, email });

    const response = await post("/v1/invites", invite, "olive");

    expect(response.status).toBe(201);
    expect(sms.sent).toEqual([]);
    expect(email.sent).toEqual([]);
    expect(db.calls).toHaveLength(1);
    expect(db.calls[0]?.text).toContain("create_invite");
  });
});

describe("POST /v1/invites/join", () => {
  it("given the invited person, when they post the token to join, then they get 200 with the business", async () => {
    const { post, db } = setup();
    const response = await post("/v1/invites/join", { token: TOKEN }, "tia");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      business: {
        id: BUSINESS,
        name: "Key Pro",
        timeZone: "America/New_York",
        defaultTechPercent: 35,
      },
    });
    expect(db.calls[0]?.userId).toBe(TIA);
    expect(db.calls[0]?.params).not.toContain(TOKEN);
  });

  it("given an expired or replaced invite, when the invited person joins with it, then the answer is 409 invite_expired with a message that names no business", async () => {
    const response = await setup("expired").post("/v1/invites/join", { token: TOKEN }, "tia");
    const error = await errorOf(response);
    expect(response.status).toBe(409);
    expect(error.code).toBe("invite_expired");
    expect(error.message).not.toContain("Key Pro");
  });

  it("given an unknown token, another person's invite or an invite someone else used, when someone joins with it, then the answer is 404 invite_not_found with a message that names no business", async () => {
    const response = await setup("not_found").post("/v1/invites/join", { token: TOKEN }, "tia");
    const error = await errorOf(response);
    expect(response.status).toBe(404);
    expect(error.code).toBe("invite_not_found");
    expect(error.message).not.toContain("Key Pro");
  });

  it("given a join body with no token or a short one, when it is posted, then the answer is 400", async () => {
    const { post, db } = setup();
    expect((await post("/v1/invites/join", {}, "tia")).status).toBe(400);
    expect((await post("/v1/invites/join", { token: "abc" }, "tia")).status).toBe(400);
    expect(db.calls).toEqual([]);
  });

  it("given no token, when an invite is posted or joined, then the answer is 401", async () => {
    const { post, db } = setup();
    expect((await post("/v1/invites", invite, null)).status).toBe(401);
    expect((await post("/v1/invites/join", { token: TOKEN }, null)).status).toBe(401);
    expect(db.calls).toEqual([]);
  });
});

// B38 (spec 2026-12-21-0300-invite-a-tech-phone, Permissions).
describe("POST /v1/invites permissions (B38)", () => {
  it("Given a tech, when they call `POST /v1/invites`, then the answer is 403 `permission_denied`", async () => {
    const { post, db } = setup();

    const response = await post("/v1/invites", invite, "ann");

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(db.calls).toEqual([]);
  });
});

describe("POST /v1/invites/join rate limit", () => {
  const join = (post: ReturnType<typeof setup>["post"], token: string, ip = "1.1.1.1") =>
    post("/v1/invites/join", { token: TOKEN }, token, { "x-forwarded-for": ip });

  it("given a signed-in person, when they join 10 times in the window, then the 11th answers 429 rate_limited and the database is not called", async () => {
    const { post, db } = setup();
    for (let n = 0; n < 10; n++) expect((await join(post, "u1")).status).toBe(200);
    const callsBefore = db.calls.length;

    const refused = await join(post, "u1");

    expect(refused.status).toBe(429);
    expect((await errorOf(refused)).code).toBe("rate_limited");
    expect(db.calls).toHaveLength(callsBefore);
  });

  it("given one person refused, when another person joins from the same address, then it works", async () => {
    const { post } = setup();
    for (let n = 0; n < 11; n++) await join(post, "u1");

    expect((await join(post, "u2")).status).toBe(200);
  });

  it("given 30 calls from one address by different people, when another person joins from it, then 429; from another address it works", async () => {
    const { post } = setup();
    for (let n = 0; n < 30; n++) expect((await join(post, `u${100 + n}`)).status).toBe(200);

    expect((await join(post, "u200")).status).toBe(429);
    expect((await join(post, "u200", "2.2.2.2")).status).toBe(200);
  });

  it("given a refused address, when a person joins, then their own tries are not spent", async () => {
    const { post } = setup();
    for (let n = 0; n < 30; n++) await join(post, `u${100 + n}`);
    for (let n = 0; n < 5; n++) expect((await join(post, "u300")).status).toBe(429);

    // u300 asked 5 times from the blocked address; from a free address they still have 10 tries.
    for (let n = 0; n < 10; n++) expect((await join(post, "u300", "3.3.3.3")).status).toBe(200);
  });

  it("given no known address (no header, no socket), when 31 people join, then none is refused by address, but one person is still limited", async () => {
    const { post } = setup();
    for (let n = 0; n < 31; n++) {
      expect((await post("/v1/invites/join", { token: TOKEN }, `u${600 + n}`)).status).toBe(200);
    }
    for (let n = 0; n < 9; n++) await post("/v1/invites/join", { token: TOKEN }, "u600");

    expect((await post("/v1/invites/join", { token: TOKEN }, "u600")).status).toBe(429);
  });

  it("given a caller who sends their own X-Forwarded-For entries, when the last entry is the same, then they share one limit", async () => {
    const { post } = setup();
    for (let n = 0; n < 30; n++) {
      await join(post, `u${400 + n}`, `${n}.${n}.${n}.${n}, 9.9.9.9`);
    }

    expect((await join(post, "u500", "7.7.7.7, 9.9.9.9")).status).toBe(429);
  });

  // B178: spec agent-os/specs/2026-12-15-1948-shared-rate-limits ("Per-route limits move to the shared store").
  it("given the join limits (10 per user, 30 per address, 15 minutes), when they run on the shared store, then the B52 route tests pass unchanged (two API instances share one count)", async () => {
    const rateLimits = createMemoryRateLimits({ now: () => Date.now() });
    const first = setup("joined", false, { rateLimits });
    const second = setup("joined", false, { rateLimits });
    for (let n = 0; n < 5; n++) expect((await join(first.post, "u1")).status).toBe(200);
    for (let n = 0; n < 5; n++) expect((await join(second.post, "u1")).status).toBe(200);

    const eleventh = await join(first.post, "u1");

    expect(eleventh.status).toBe(429);
    expect((await errorOf(eleventh)).code).toBe("rate_limited");
  });

  it("given a refused call, when it is logged, then the log has the limit name and no IP, token or phone", async () => {
    const { post, warns } = setup();
    for (let n = 0; n < 11; n++) await join(post, "u1", "5.5.5.5");

    const line = JSON.stringify(warns);
    // The access log and error handler warn too; ours is the one that names the limit.
    expect(warns.filter((w) => w.message.startsWith("join refused"))).toHaveLength(1);
    expect(line).toContain("join_per_user");
    expect(line).not.toMatch(/5\.5\.5\.5|u1"|ttttt/);
  });
});

// SHA-256 hex, written here: an http test may not import the crypto adapter (boundaries).
const hashInviteToken = (token: string) => createHash("sha256").update(token).digest("hex");

const INVITE = "0193b6a0-7c00-7000-8000-0000000000f1";
const NEW_INVITE = "0193b6a0-7c00-7000-8000-0000000000f2";
const SENT = "2026-12-14T20:00:00+00:00";

type ResendOutcome = "resent" | "used" | "already_member" | "not_found";
type CancelOutcome = "canceled" | "used" | "not_found";

/** A database that answers like identity.pending_invites, resend_invite and cancel_invite. */
function setupTeamInvites(
  resend: ResendOutcome = "resent",
  cancel: CancelOutcome = "canceled",
  deps: Partial<AppDeps> = {},
) {
  const db = createFakeDb((text, params) => {
    if (text.includes("pending_invites")) {
      return [
        {
          answer: [
            {
              id: INVITE,
              name: "Tia",
              phone: "+15551234567",
              email: null,
              channel: null,
              tech_percent: 45,
              sent_at: SENT,
              expires_at: "2026-12-21T20:00:00+00:00",
              expired: false,
            },
            {
              id: NEW_INVITE,
              name: "Ted",
              phone: null,
              email: "ted@example.com",
              channel: "email",
              tech_percent: 35,
              sent_at: "2026-12-01T20:00:00+00:00",
              expires_at: "2026-12-08T20:00:00+00:00",
              expired: true,
            },
          ],
        },
      ];
    }
    if (text.includes("resend_invite")) {
      if (resend !== "resent") return [{ answer: { outcome: resend } }];
      const invite = {
        id: NEW_INVITE,
        business_id: params[0],
        phone: params[2] === "email" ? null : "+15551234567",
        email: params[4],
        channel: params[2],
        name: "Tia",
        tech_percent: 45,
        expires_at: new Date(NOW + DAYS).toISOString().replace("Z", "+00:00"),
      };
      return [{ answer: { outcome: "resent", invite, business_name: "Key Pro" } }];
    }
    return [{ answer: { outcome: cancel } }];
  });
  const verifyToken = async (token: string): Promise<Caller> => {
    const caller = callers[token];
    if (!caller) throw new Error("unknown test token");
    return caller;
  };
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken,
    db,
    ...deps,
  });
  const auth = (token: string) => ({ authorization: `Bearer ${token}` });
  const list = (query: string, token: string) =>
    app.request(`/v1/invites${query}`, { headers: auth(token) });
  const act = (verb: "resend" | "cancel", id: string, payload: unknown, token: string) =>
    app.request(`/v1/invites/${id}/${verb}`, {
      method: "POST",
      headers: { ...auth(token), "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
  return { list, act, db };
}

describe("GET /v1/invites", () => {
  it("given an owner, when they list invites, then they get 200 with the pending invites and no token", async () => {
    const { list, db } = setupTeamInvites();
    const response = await list(`?businessId=${BUSINESS}`, "olive");
    const text = await response.text();
    expect(response.status).toBe(200);
    expect(JSON.parse(text)).toEqual({
      invites: [
        {
          id: INVITE,
          name: "Tia",
          phone: "+15551234567",
          email: null,
          channel: null,
          techPercent: 45,
          sentAt: "2026-12-14T20:00:00.000Z",
          expiresAt: "2026-12-21T20:00:00.000Z",
          expired: false,
        },
        {
          id: NEW_INVITE,
          name: "Ted",
          phone: null,
          email: "ted@example.com",
          channel: "email",
          techPercent: 35,
          sentAt: "2026-12-01T20:00:00.000Z",
          expiresAt: "2026-12-08T20:00:00.000Z",
          expired: true,
        },
      ],
    });
    expect(text).not.toMatch(/token/i);
    expect(db.calls.map((c) => c.params)).toEqual([[BUSINESS]]);
  });
});

describe("POST /v1/invites/{inviteId}/resend", () => {
  it("given an owner, when they resend a pending invite, then they get 201 with the new invite and a new token, and the token's hash is what the database stored", async () => {
    const { act, db } = setupTeamInvites();
    const response = await act("resend", INVITE, { businessId: BUSINESS }, "olive");
    const answer = (await response.json()) as {
      invite: { id: string; phone: string; expiresAt: string };
      token: string;
    };

    expect(response.status).toBe(201);
    expect(answer.invite).toMatchObject({ id: NEW_INVITE, phone: "+15551234567", name: "Tia" });
    expect(Date.parse(answer.invite.expiresAt) - NOW).toBe(DAYS);
    expect(answer.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(db.calls[0]?.userId).toBe(OLIVE);
    expect(db.calls[0]?.params).toEqual([
      BUSINESS,
      INVITE,
      null,
      null,
      null,
      hashInviteToken(answer.token),
    ]);
  });

  it("given an owner, when they resend a used invite, then they get 409 invite_used", async () => {
    const { act } = setupTeamInvites("used");
    const response = await act("resend", INVITE, { businessId: BUSINESS }, "olive");
    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("invite_used");
  });

  it("given an owner, when they resend an invite whose phone is an active member, then they get 409 already_member", async () => {
    const { act } = setupTeamInvites("already_member");
    const response = await act("resend", INVITE, { businessId: BUSINESS }, "olive");
    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("already_member");
  });

  it("given an owner, when they resend or cancel an unknown invite, then they get 404 not_found", async () => {
    const { act, db } = setupTeamInvites("not_found", "not_found");
    const resend = await act("resend", INVITE, { businessId: BUSINESS }, "olive");
    const cancel = await act("cancel", INVITE, { businessId: BUSINESS }, "olive");
    expect(resend.status).toBe(404);
    expect((await errorOf(resend)).code).toBe("not_found");
    expect(cancel.status).toBe(404);
    expect((await errorOf(cancel)).code).toBe("not_found");
    expect(db.calls).toHaveLength(2);
  });
});

// B477. Spec: agent-os/specs/2026-12-22-2345-invite-channels (API)
describe("POST /v1/invites/{inviteId}/resend by another way", () => {
  const byEmail = { businessId: BUSINESS, channel: "email", email: "tia@example.com" };

  it("Given a resend with channel `email` and an address, when it is sent, then the database gets them, the email goes out and the answer says so", async () => {
    const email = createFakeEmailSender();
    const { act, db } = setupTeamInvites("resent", "canceled", { email });

    const response = await act("resend", INVITE, byEmail, "olive");

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      invite: { phone: null, email: "tia@example.com", channel: "email" },
      emailSent: true,
    });
    // The owner for the day's email count (B526) is read before it.
    const resend = db.calls.find((call) => call.text.includes("resend_invite"));
    expect(resend?.params.slice(0, 5)).toEqual([
      BUSINESS,
      INVITE,
      "email",
      null,
      "tia@example.com",
    ]);
    expect(email.sent).toHaveLength(1);
  });

  it("Given a resend with a channel and no contact, or a contact and no channel, when it is sent, then the answer is 400", async () => {
    const { act, db } = setupTeamInvites();
    const bodies = [{ channel: "email" }, { channel: "text" }, { email: "tia@example.com" }];

    for (const body of bodies) {
      const answer = await act("resend", INVITE, { businessId: BUSINESS, ...body }, "olive");
      expect(answer.status).toBe(400);
    }
    expect(db.calls).toEqual([]);
  });

  it("Given 3 emails to one address in a day, when a resend asks one more, then the answer is 429 and nothing is sent", async () => {
    const email = createFakeEmailSender();
    const { act } = setupTeamInvites("resent", "canceled", { email });
    for (let n = 0; n < 3; n++) await act("resend", INVITE, byEmail, "olive");

    const fourth = await act("resend", INVITE, byEmail, "olive");

    expect(fourth.status).toBe(429);
    expect(email.sent).toHaveLength(3);
  });

  it("Given resends that are refused (unknown, used, already a member), when a real one follows, then they spent none of the address's emails", async () => {
    const rateLimits = createMemoryRateLimits();
    const email = createFakeEmailSender();
    for (const outcome of ["not_found", "used", "already_member"] as const) {
      const { act } = setupTeamInvites(outcome, "canceled", { email, rateLimits });
      expect((await act("resend", INVITE, byEmail, "olive")).status).toBeGreaterThan(403);
    }
    const { act } = setupTeamInvites("resent", "canceled", { email, rateLimits });

    for (let n = 0; n < 3; n++)
      expect((await act("resend", INVITE, byEmail, "olive")).status).toBe(201);
  });
});

describe("POST /v1/invites/{inviteId}/cancel", () => {
  it("given an owner, when they cancel a pending invite, then they get 204, and again 204 when they send it again", async () => {
    const { act, db } = setupTeamInvites();
    const first = await act("cancel", INVITE, { businessId: BUSINESS }, "olive");
    const again = await act("cancel", INVITE, { businessId: BUSINESS }, "olive");
    expect(first.status).toBe(204);
    expect(again.status).toBe(204);
    expect(db.calls.map((c) => c.params)).toEqual([
      [BUSINESS, INVITE],
      [BUSINESS, INVITE],
    ]);
  });

  it("given an owner, when they cancel a used invite, then they get 409 invite_used", async () => {
    const { act } = setupTeamInvites("resent", "used");
    const response = await act("cancel", INVITE, { businessId: BUSINESS }, "olive");
    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("invite_used");
  });
});

describe("team invite routes: who may call them", () => {
  const calls = {
    list: (t: ReturnType<typeof setupTeamInvites>, business: string, token: string) =>
      t.list(`?businessId=${business}`, token),
    resend: (t: ReturnType<typeof setupTeamInvites>, business: string, token: string) =>
      t.act("resend", INVITE, { businessId: business }, token),
    cancel: (t: ReturnType<typeof setupTeamInvites>, business: string, token: string) =>
      t.act("cancel", INVITE, { businessId: business }, token),
  };

  it("given a tech, when they call any of the four routes, then they get 403 permission_denied and the database is not called", async () => {
    const t = setupTeamInvites();
    for (const call of Object.values(calls)) {
      const response = await call(t, BUSINESS, "ann");
      expect(response.status).toBe(403);
      expect((await errorOf(response)).code).toBe("permission_denied");
    }
    expect(t.db.calls).toEqual([]);
  });

  it("given a business the caller is not in, when they call any of the four routes for it, then they get 404 not_found and the database is not called", async () => {
    const t = setupTeamInvites();
    for (const call of Object.values(calls)) {
      expect((await call(t, BUSINESS, "olive")).status).toBeLessThan(300);
    }
    t.db.calls.length = 0;

    for (const call of Object.values(calls)) {
      const response = await call(t, OTHER_BUSINESS, "olive");
      expect(response.status).toBe(404);
      expect((await errorOf(response)).code).toBe("not_found");
    }
    expect(t.db.calls).toEqual([]);
  });

  it("given a signed-in person with no business, when they call any of the four routes, then they get 403 no_business", async () => {
    const t = setupTeamInvites();
    for (const call of Object.values(calls)) {
      const response = await call(t, BUSINESS, "tia");
      expect(response.status).toBe(403);
      expect((await errorOf(response)).code).toBe("no_business");
    }
    expect(t.db.calls).toEqual([]);
  });

  it("given a missing or non-UUID businessId or inviteId, when a route is called, then the answer is 400 validation_failed", async () => {
    const t = setupTeamInvites();
    const answers = [
      await t.list("", "olive"),
      await t.list("?businessId=nope", "olive"),
      await t.act("resend", INVITE, {}, "olive"),
      await t.act("resend", "not-a-uuid", { businessId: BUSINESS }, "olive"),
      await t.act("cancel", INVITE, { businessId: "nope" }, "olive"),
      await t.act("cancel", "not-a-uuid", { businessId: BUSINESS }, "olive"),
    ];
    for (const response of answers) {
      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
    }
    expect(t.db.calls).toEqual([]);
  });
});

// B38 invite preview (spec 2026-12-21-0300-invite-a-tech-phone, Preview). Before sign in, the
// Invitation screen names the business. The token is the proof; an IP limit guards it.
const PREVIEW_TOKEN = "k".repeat(43);

/**
 * A database that answers like identity.preview_invite: `{ business_name, invited_name,
 * expires_at, time_zone }` for a live invite, else null. This fake answers more than the screen may show, so the test proves the
 * route drops phone, percent, inviter and id.
 */
function setupPreview(live = true) {
  const db = createFakeDb((text) => {
    if (!text.includes("preview_invite")) return [];
    if (!live) return [{ answer: null }];
    return [
      {
        answer: {
          id: "0193b6a0-7c00-7000-8000-0000000000f1",
          business_id: BUSINESS,
          business_name: "Key Pro",
          invited_name: "Tia",
          phone: "+15551234567",
          tech_percent: 40,
          expires_at: "2026-12-20T20:00:00+00:00",
          time_zone: "America/Chicago",
          inviter_name: "Olive",
        },
      },
    ];
  });
  const verifyToken = async (): Promise<Caller> => {
    throw new Error("preview needs no sign in");
  };
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken,
    db,
  });
  // ip null: no forwarded header and no socket, so the address is unknown.
  const preview = (token: string, ip: string | null = "1.1.1.1") =>
    app.request("/auth/invites/preview", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(ip === null ? {} : { "x-forwarded-for": ip }),
      },
      body: JSON.stringify({ token }),
    });
  return { preview, db };
}

describe("POST /auth/invites/preview", () => {
  it("Given a live invite token, when the preview is asked, then the answer is the business name, the invited name, the end and the business's time zone, and no phone, percent, inviter or invite id", async () => {
    const { preview, db } = setupPreview();

    const response = await preview(PREVIEW_TOKEN);
    const text = await response.text();

    expect(response.status).toBe(200);
    expect(JSON.parse(text)).toEqual({
      invite: {
        businessName: "Key Pro",
        invitedName: "Tia",
        expiresAt: "2026-12-20T20:00:00.000Z",
        timeZone: "America/Chicago",
      },
    });
    expect(text).not.toMatch(/5551234567|40|Olive|0000000000f1|00000000000a/);
    expect(db.calls).toHaveLength(1);
    expect(db.calls[0]?.params).toEqual([hashInviteToken(PREVIEW_TOKEN)]);
    expect(db.calls[0]?.params).not.toContain(PREVIEW_TOKEN);
  });

  it("Given a used, expired, replaced, canceled or unknown token or a deleted business, when the preview is asked, then the answer is one 404 `invite_not_found` with no time zone", async () => {
    const { preview } = setupPreview(false);

    const response = await preview(PREVIEW_TOKEN);
    const body = (await response.json()) as ApiError;

    expect(response.status).toBe(404);
    expect(body.error.code).toBe("invite_not_found");
    expect(body.error.message).not.toMatch(/used|expired|replaced|canceled|deleted/i);
    expect(JSON.stringify(body)).not.toMatch(/time_?zone/i);
  });

  it("Given 30 preview calls from one IP in 15 minutes, when another comes, then the answer is 429 `rate_limited`", async () => {
    const { preview, db } = setupPreview();
    for (let n = 0; n < 30; n++) expect((await preview(PREVIEW_TOKEN)).status).toBe(200);
    const callsBefore = db.calls.length;

    const refused = await preview(PREVIEW_TOKEN);
    const elsewhere = await preview(PREVIEW_TOKEN, "2.2.2.2");

    expect(refused.status).toBe(429);
    expect((await errorOf(refused)).code).toBe("rate_limited");
    expect(elsewhere.status).toBe(200);
    expect(db.calls).toHaveLength(callsBefore + 1);
  });

  it("Given no known address, when 30 previews come in 15 minutes and then another, then the answer is 429 `rate_limited`", async () => {
    const { preview, db } = setupPreview();
    for (let n = 0; n < 30; n++) expect((await preview(PREVIEW_TOKEN, null)).status).toBe(200);
    const callsBefore = db.calls.length;

    const refused = await preview(PREVIEW_TOKEN, null);

    expect(refused.status).toBe(429);
    expect((await errorOf(refused)).code).toBe("rate_limited");
    expect(db.calls).toHaveLength(callsBefore);
  });

  it("Given a token shorter than 43 characters, when the preview is asked, then the answer is 400 `validation_failed`", async () => {
    const { preview, db } = setupPreview();

    const response = await preview("k".repeat(42));

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(db.calls).toEqual([]);
  });
});

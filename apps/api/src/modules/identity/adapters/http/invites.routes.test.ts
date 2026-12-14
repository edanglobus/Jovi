import { type ApiError, INVITE_DAYS } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger, type Logger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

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
function setup(join: "joined" | "expired" | "not_found" = "joined", member = false) {
  const db = createFakeDb((text, params) => {
    if (text.includes("create_invite")) {
      if (member) return [{ answer: { outcome: "already_member" } }];
      const [business_id, phone, name, percent] = params;
      const invite = {
        id: "0193b6a0-7c00-7000-8000-0000000000f1",
        business_id,
        phone,
        name,
        tech_percent: percent ?? 35,
        expires_at: new Date(NOW + DAYS).toISOString().replace("Z", "+00:00"),
      };
      return [{ answer: { outcome: "created", invite } }];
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

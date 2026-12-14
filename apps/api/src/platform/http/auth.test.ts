import type { ApiError, PermissionKey } from "@jovi/shared";
import { Hono } from "hono";
import {
  createLocalJWKSet,
  errors,
  exportJWK,
  generateKeyPair,
  type JWTPayload,
  SignJWT,
} from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import { createLogger } from "../logger";
import { createFakeErrorReporter } from "../monitoring";
import {
  type AppEnv,
  assertCan,
  auth,
  createErrorHandler,
  createSupabaseTokenVerifier,
  rejectAllTokens,
  requestContext,
  requirePermission,
  type TokenVerifier,
} from "./index";

const SUPABASE_URL = "https://test-project.supabase.co";
const ISSUER = `${SUPABASE_URL}/auth/v1`;
const USER = "6f1c2a4e-8b3d-4c5e-9f00-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000c";
const STRANGER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";

type Key = Awaited<ReturnType<typeof generateKeyPair>>["privateKey"];
let signingKey: Key;
let otherKey: Key;
let verify: TokenVerifier;

beforeAll(async () => {
  const pair = await generateKeyPair("ES256");
  signingKey = pair.privateKey;
  otherKey = (await generateKeyPair("ES256")).privateKey;
  const jwk = { ...(await exportJWK(pair.publicKey)), kid: "k1", alg: "ES256" };
  verify = createSupabaseTokenVerifier(SUPABASE_URL, createLocalJWKSet({ keys: [jwk] }));
});

/** A token shaped like the ones Supabase Auth issues after our access token hook. */
function sign(claims: JWTPayload = {}, options: { key?: Key; expiresIn?: string } = {}) {
  return new SignJWT({
    role: "authenticated",
    businesses: { [BUSINESS]: ["job.create"] },
    ...claims,
  })
    .setProtectedHeader({ alg: "ES256", kid: "k1" })
    .setIssuer(typeof claims.iss === "string" ? claims.iss : ISSUER)
    .setAudience(claims.aud ?? "authenticated")
    .setSubject(claims.sub ?? USER)
    .setIssuedAt()
    .setExpirationTime(options.expiresIn ?? "1h")
    .sign(options.key ?? signingKey);
}

function setup(verifier: TokenVerifier = verify) {
  const lines: string[] = [];
  const logger = createLogger("debug", {}, (line) => lines.push(line));
  const app = new Hono<AppEnv>();
  const ran: string[] = [];
  app.use(requestContext(logger));
  app.onError(createErrorHandler(createFakeErrorReporter()));
  app.use("/v1/*", auth(verifier));
  app.get("/v1/me", (c) => c.json(c.get("caller")));
  // Wired wrong on purpose: a permission check without the auth middleware in front.
  app.post("/open/jobs", requirePermission("job.create"), (c) => c.json({ ok: true }));
  app.post("/v1/jobs", requirePermission("job.create" satisfies PermissionKey), (c) => {
    ran.push("create");
    return c.json({ ok: true });
  });
  app.post("/v1/team", requirePermission("team.manage"), (c) => {
    ran.push("team");
    return c.json({ ok: true });
  });
  // A route on one record: the business comes from the record (here the path), never the session.
  app.post("/v1/records/:business/close", (c) => {
    const caller = c.get("caller");
    if (!caller) throw new Error("auth missing");
    assertCan(caller, c.req.param("business"), "job.close");
    ran.push("close");
    return c.json({ ok: true });
  });
  const call = (path: string, token?: string, method = "GET") =>
    app.request(path, {
      method,
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
  const raw = (path: string, headers: Record<string, string>) => app.request(path, { headers });
  return { call, raw, lines, ran };
}

async function errorCode(response: Response) {
  return ((await response.json()) as ApiError).error.code;
}

describe("token check", () => {
  it("Given a /v1 request without a token, when it arrives, then it gets 401 not_signed_in", async () => {
    const response = await setup().call("/v1/me");

    expect(response.status).toBe(401);
    expect(await errorCode(response)).toBe("not_signed_in");
  });

  it("Given a /v1 request without a token, when it arrives, then it gets 401 not_signed_in (not a Bearer header)", async () => {
    const { raw } = setup();
    const response = await raw("/v1/me", { authorization: "Basic dXNlcjpwYXNz" });
    const lowerCase = await raw("/v1/me", { authorization: `bearer ${await sign()}` });

    expect(response.status).toBe(401);
    expect(await errorCode(response)).toBe("not_signed_in");
    expect(lowerCase.status).toBe(200);
  });

  it("Given a token signed by another key, when it arrives, then it gets 401 token_invalid", async () => {
    const response = await setup().call("/v1/me", await sign({}, { key: otherKey }));

    expect(response.status).toBe(401);
    expect(await errorCode(response)).toBe("token_invalid");
  });

  it("Given a token signed by another key, when it arrives, then it gets 401 token_invalid (unsigned or shared-secret HS256)", async () => {
    const { call } = setup();
    const valid = await sign();
    const [, payload] = valid.split(".");
    const header = (alg: string) =>
      Buffer.from(JSON.stringify({ alg, typ: "JWT", kid: "k1" })).toString("base64url");
    const hs256 = await new SignJWT({ role: "authenticated" })
      .setProtectedHeader({ alg: "HS256", kid: "k1" })
      .setIssuer(ISSUER)
      .setAudience("authenticated")
      .setSubject(USER)
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode("super-secret-jwt-token-with-at-least-32-characters"));

    const unsigned = await call("/v1/me", `${header("none")}.${payload}.`);
    const shared = await call("/v1/me", hs256);

    expect([unsigned.status, shared.status]).toEqual([401, 401]);
    expect(await errorCode(shared)).toBe("token_invalid");
  });

  it("Given the public keys can't be fetched, when a token arrives, then it gets 503 auth_unavailable, not a sign-out", async () => {
    const timeout = createSupabaseTokenVerifier(SUPABASE_URL, () => {
      throw new errors.JWKSTimeout();
    });
    const offline = createSupabaseTokenVerifier(SUPABASE_URL, () => {
      throw new TypeError("fetch failed");
    });

    const serverError = createSupabaseTokenVerifier(SUPABASE_URL, () => {
      throw new errors.JOSEError("Expected 200 OK from the JSON Web Key Set HTTP response");
    });

    const first = await setup(timeout).call("/v1/me", await sign());
    const second = await setup(offline).call("/v1/me", await sign());
    const third = await setup(serverError).call("/v1/me", await sign());

    expect([first.status, second.status, third.status]).toEqual([503, 503, 503]);
    expect(await errorCode(first)).toBe("auth_unavailable");
  });

  it("Given an expired token, when it arrives, then it gets 401 token_invalid", async () => {
    const response = await setup().call("/v1/me", await sign({}, { expiresIn: "-1m" }));

    expect(response.status).toBe(401);
    expect(await errorCode(response)).toBe("token_invalid");
  });

  it("Given a token from another issuer, when it arrives, then it gets 401 token_invalid", async () => {
    const response = await setup().call(
      "/v1/me",
      await sign({ iss: "https://other-project.supabase.co/auth/v1" }),
    );

    expect(response.status).toBe(401);
    expect(await errorCode(response)).toBe("token_invalid");
  });

  it("Given a token for another audience or role, when it arrives, then it gets 401 token_invalid", async () => {
    const { call } = setup();

    const otherAudience = await call("/v1/me", await sign({ aud: "anon" }));
    const anonRole = await call("/v1/me", await sign({ role: "anon" }));
    const notAUser = await call("/v1/me", await sign({ sub: "service" }));

    expect([otherAudience.status, anonRole.status, notAUser.status]).toEqual([401, 401, 401]);
    expect([
      await errorCode(otherAudience),
      await errorCode(anonRole),
      await errorCode(notAUser),
    ]).toEqual(["token_invalid", "token_invalid", "token_invalid"]);
  });

  it("Given a valid token, when the route runs, then it sees the caller's user id and each business with its permissions", async () => {
    const response = await setup().call(
      "/v1/me",
      await sign({
        businesses: { [BUSINESS]: ["job.create", "team.manage"], [OTHER_BUSINESS]: ["job.accept"] },
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      userId: USER,
      businesses: { [BUSINESS]: ["job.create", "team.manage"], [OTHER_BUSINESS]: ["job.accept"] },
      businessesTruncated: false,
    });
  });

  it("Given a token whose businesses claim holds bad business ids or unknown keys, when it arrives, then those are dropped, never trusted", async () => {
    const { call } = setup();

    const badIds = await call(
      "/v1/me",
      await sign({
        businesses: {
          "not-a-uuid": ["team.manage"],
          ["__proto__"]: ["team.manage"],
          [BUSINESS]: ["admin.everything", 7, "job.create"],
          [OTHER_BUSINESS]: { "team.manage": true },
        },
      }),
    );
    const notAMap = await call("/v1/me", await sign({ businesses: ["team.manage"] }));
    const oldShape = await call(
      "/v1/me",
      await sign({ businesses: undefined, business_id: BUSINESS, permissions: ["team.manage"] }),
    );

    expect(await badIds.json()).toEqual({
      userId: USER,
      businesses: { [BUSINESS]: ["job.create"], [OTHER_BUSINESS]: [] },
      businessesTruncated: false,
    });
    expect(await notAMap.json()).toEqual({
      userId: USER,
      businesses: {},
      businessesTruncated: false,
    });
    expect(await oldShape.json()).toEqual({
      userId: USER,
      businesses: {},
      businessesTruncated: false,
    });
  });

  it("Given a server without a Supabase URL, when a /v1 request arrives with any token, then it gets 401 token_invalid", async () => {
    const response = await setup(rejectAllTokens).call("/v1/me", await sign());

    expect(response.status).toBe(401);
    expect(await errorCode(response)).toBe("token_invalid");
  });

  it("Given any /v1 request, when it is logged, then the token is not in the logs", async () => {
    const { call, lines } = setup();
    const good = await sign();
    const bad = await sign({}, { key: otherKey });

    await call("/v1/me", good);
    await call("/v1/me", bad);

    const logs = lines.join("\n");
    expect(logs).not.toContain(good.split(".")[1]);
    expect(logs).not.toContain(bad.split(".")[2]);
  });
});

describe("permissions", () => {
  it("Given a caller whose permissions in any business list the route's action, when they call it, then the route runs", async () => {
    const { call, ran } = setup();
    const token = await sign({
      businesses: { [BUSINESS]: ["job.accept"], [OTHER_BUSINESS]: ["job.create"] },
    });

    const response = await call("/v1/jobs", token, "POST");

    expect(response.status).toBe(200);
    expect(ran).toEqual(["create"]);
  });

  it("Given a caller without the route's action in any business, when they call it, then they get 403 permission_denied and the route does not run", async () => {
    const { call, ran } = setup();

    const response = await call("/v1/team", await sign(), "POST");

    expect(response.status).toBe(403);
    expect(await errorCode(response)).toBe("permission_denied");
    expect(ran).toEqual([]);
  });

  it("Given a caller with no business, when they call a route that needs an action, then they get 403 no_business", async () => {
    const { call, ran } = setup();

    const response = await call("/v1/jobs", await sign({ businesses: {} }), "POST");
    const close = await call(
      `/v1/records/${BUSINESS}/close`,
      await sign({ businesses: {} }),
      "POST",
    );

    expect([response.status, close.status]).toEqual([403, 403]);
    expect([await errorCode(response), await errorCode(close)]).toEqual([
      "no_business",
      "no_business",
    ]);
    expect(ran).toEqual([]);
  });

  it("Given a caller whose role in the record's business holds the action, when they act on that record, then the action runs", async () => {
    const { call, ran } = setup();
    const token = await sign({ businesses: { [OTHER_BUSINESS]: ["job.close"] } });

    const response = await call(`/v1/records/${OTHER_BUSINESS}/close`, token, "POST");

    expect(response.status).toBe(200);
    expect(ran).toEqual(["close"]);
  });

  it("Given a caller who holds the action only in another business, when they act on a record of a business they are a member of, then they get 403 permission_denied", async () => {
    const { call, ran } = setup();
    const token = await sign({
      businesses: { [BUSINESS]: ["job.create"], [OTHER_BUSINESS]: ["job.close"] },
    });

    const response = await call(`/v1/records/${BUSINESS}/close`, token, "POST");

    expect(response.status).toBe(403);
    expect(await errorCode(response)).toBe("permission_denied");
    expect(ran).toEqual([]);
  });

  it("Given a caller who is not a member of the record's business, when they act on it, then they get 404 not_found", async () => {
    const { call, ran } = setup();
    const token = await sign({ businesses: { [BUSINESS]: ["job.close"] } });

    const response = await call(`/v1/records/${STRANGER_BUSINESS}/close`, token, "POST");
    const notAnId = await call("/v1/records/__proto__/close", token, "POST");

    expect([response.status, notAnId.status]).toEqual([404, 404]);
    expect(await errorCode(response)).toBe("not_found");
    expect(ran).toEqual([]);
  });

  it("Given a route that needs an action but has no auth in front, when it is called, then it gets 401 not_signed_in", async () => {
    const response = await setup().call("/open/jobs", await sign(), "POST");

    expect(response.status).toBe(401);
    expect(await errorCode(response)).toBe("not_signed_in");
  });
});

describe("businesses left out of the token (B92)", () => {
  const LEFT_OUT = "left out businesses";
  const warnLines = (lines: string[]) =>
    lines
      .map((line) => JSON.parse(line) as Record<string, unknown>)
      .filter((l) => String(l.message).includes(LEFT_OUT));

  it("Given a valid token with businesses_truncated true, when it is verified, then the caller has businessesTruncated true", async () => {
    const { call } = setup();

    const response = await call("/v1/me", await sign({ businesses_truncated: true }));

    expect(((await response.json()) as { businessesTruncated?: boolean }).businessesTruncated).toBe(
      true,
    );
  });

  it("Given a valid token without the claim, or with a value other than true, when it is verified, then the caller has businessesTruncated false and the same businesses as before", async () => {
    const { call } = setup();

    const bodies = await Promise.all(
      [
        {},
        { businesses_truncated: "true" },
        { businesses_truncated: 1 },
        { businesses_truncated: false },
      ].map(
        async (claims) =>
          (await call("/v1/me", await sign(claims))).json() as Promise<Record<string, unknown>>,
      ),
    );

    for (const body of bodies) {
      expect(body.businessesTruncated).toBe(false);
      expect(body.businesses).toEqual({ [BUSINESS]: ["job.create"] });
    }
  });

  it('Given a caller with businessesTruncated true, when they call a /v1 route, then exactly one warn line "token left out businesses" is written with userId and businessCount, and the answer is the same as without the flag', async () => {
    const flagged = setup();
    const plain = setup();

    const withFlag = await flagged.call(
      "/v1/jobs",
      await sign({ businesses_truncated: true }),
      "POST",
    );
    const without = await plain.call("/v1/jobs", await sign(), "POST");

    const found = warnLines(flagged.lines);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({
      severity: "WARNING",
      message: "token left out businesses",
      userId: USER,
      businessCount: 1,
    });
    expect([withFlag.status, await withFlag.json()]).toEqual([
      without.status,
      await without.json(),
    ]);
  });

  it("Given that warn line, when it is read, then it holds no phone, name, token or business id", async () => {
    const { call, lines } = setup();
    const token = await sign({
      businesses_truncated: true,
      phone: "15550000011",
      name: "Ann Lock",
    });

    await call("/v1/me", token);

    const [line] = warnLines(lines);
    expect(Object.keys(line ?? {}).sort()).toEqual(
      ["businessCount", "message", "requestId", "severity", "time", "userId"].filter(
        (k) => k in (line ?? {}),
      ),
    );
    const text = JSON.stringify(line);
    for (const secret of [BUSINESS, "15550000011", "Ann Lock", token, token.split(".")[1] ?? "x"]) {
      expect(text).not.toContain(secret);
    }
  });

  it('Given a caller with businessesTruncated false, when they call a /v1 route, then no "token left out businesses" line is written', async () => {
    const { call, lines } = setup();

    await call("/v1/me", await sign());
    await call("/v1/me", await sign({ businesses_truncated: false }));

    expect(warnLines(lines)).toEqual([]);
  });

  it("Given a caller with businessesTruncated true, when they touch a record of a business left out of the token, then they get 404 as before", async () => {
    const { call, ran } = setup();
    const token = await sign({
      businesses_truncated: true,
      businesses: { [BUSINESS]: ["job.close"] },
    });

    const response = await call(`/v1/records/${STRANGER_BUSINESS}/close`, token, "POST");

    expect(response.status).toBe(404);
    expect(await errorCode(response)).toBe("not_found");
    expect(ran).toEqual([]);
  });

  it("Given a caller with businessesTruncated true, when they touch a record of a business in the token, then the permission check answers as before", async () => {
    const { call, ran } = setup();
    const token = await sign({
      businesses_truncated: true,
      businesses: { [BUSINESS]: ["job.create"], [OTHER_BUSINESS]: ["job.close"] },
    });

    const allowed = await call(`/v1/records/${OTHER_BUSINESS}/close`, token, "POST");
    const denied = await call(`/v1/records/${BUSINESS}/close`, token, "POST");

    expect(allowed.status).toBe(200);
    expect(denied.status).toBe(403);
    expect(await errorCode(denied)).toBe("permission_denied");
    expect(ran).toEqual(["close"]);
  });
});

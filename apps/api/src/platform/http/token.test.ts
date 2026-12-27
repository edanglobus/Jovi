// B118: the bearer verifier reads the Supabase session id, so start can tie a refresh token to it.
// Spec: agent-os/specs/2026-12-15-0135-web-stay-logged-in
import { createLocalJWKSet, exportJWK, generateKeyPair, type JWTPayload, SignJWT } from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import { createSupabaseTokenVerifier, type TokenVerifier } from "./index";

const SUPABASE_URL = "https://test-project.supabase.co";
const USER = "6f1c2a4e-8b3d-4c5e-9f00-0000000000a1";
const SESSION = "0193b6a0-7c00-7000-8000-0000000051a1";

type Key = Awaited<ReturnType<typeof generateKeyPair>>["privateKey"];
let signingKey: Key;
let verify: TokenVerifier;

beforeAll(async () => {
  const pair = await generateKeyPair("ES256");
  signingKey = pair.privateKey;
  const jwk = { ...(await exportJWK(pair.publicKey)), kid: "k1", alg: "ES256" };
  verify = createSupabaseTokenVerifier(SUPABASE_URL, createLocalJWKSet({ keys: [jwk] }));
});

const sign = (claims: JWTPayload) =>
  new SignJWT({ role: "authenticated", businesses: {}, ...claims })
    .setProtectedHeader({ alg: "ES256", kid: "k1" })
    .setIssuer(`${SUPABASE_URL}/auth/v1`)
    .setAudience("authenticated")
    .setSubject(USER)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(signingKey);

describe("bearer verifier: session id (B118)", () => {
  it("Given the bearer verifier, when an access token has a session_id claim, then Caller.sessionId holds it", async () => {
    const token = await sign({ session_id: SESSION });

    const caller = await verify(token);

    expect(caller.sessionId).toBe(SESSION);
    expect(caller.userId).toBe(USER);
  });

  it("Given the bearer verifier, when an access token has no session_id claim, then Caller.sessionId is absent and the caller is as before", async () => {
    const token = await sign({});

    const caller = await verify(token);

    expect("sessionId" in caller).toBe(false);
    expect(caller).toEqual({ userId: USER, businesses: {}, businessesTruncated: false });
  });
});

// The time of the 2-step code in the token. Spec: agent-os/specs/2026-12-26-2140-admin-door
describe("bearer verifier: the 2-step code (B680)", () => {
  const LOG_IN = 1_798_300_000;
  const CODE = LOG_IN + 60;
  const otp = { method: "otp", timestamp: LOG_IN };
  const totp = { method: "totp", timestamp: CODE };
  const read = async (claims: JWTPayload) => verify(await sign({ session_id: SESSION, ...claims }));

  /** The same session with a good code: it must have a time, else "no code" proves nothing. */
  async function expectGoodCodeIsRead() {
    const good = await read({ aal: "aal2", amr: [totp, otp] });
    expect(good.codeAt, "a good code has a time").toBeDefined();
    return good;
  }

  it("Given a token with `amr` `otp` and no `totp`, when it is read, then there is no code", async () => {
    await expectGoodCodeIsRead();

    const caller = await read({ aal: "aal2", amr: [otp] });

    expect(caller.codeAt).toBeUndefined();
  });

  it("Given a token with a `totp` time but `aal1`, when it is read, then there is no code", async () => {
    await expectGoodCodeIsRead();

    const low = await read({ aal: "aal1", amr: [totp, otp] });
    const noLevel = await read({ amr: [totp, otp] });

    expect([low.codeAt, noLevel.codeAt]).toEqual([undefined, undefined]);
  });

  it.each([
    ["a text", "totp"],
    ["null", null],
    ["an object", totp],
    ["a list of texts", ["totp"]],
    ["a list with null", [null]],
    ["a totp with no time", [{ method: "totp" }]],
    ["a totp whose time is a text", [{ method: "totp", timestamp: "soon" }]],
  ])(
    "Given a token with a broken `amr` (%s), when it is read, then there is no code and the caller is still signed in",
    async (_, amr) => {
      await expectGoodCodeIsRead();

      const caller = await read({ aal: "aal2", amr });

      expect(caller.codeAt).toBeUndefined();
      expect(caller).toMatchObject({ userId: USER, sessionId: SESSION });
    },
  );

  it("Given more than one `totp` in `amr`, when the token is read, then the newest counts", async () => {
    const newest = await expectGoodCodeIsRead();
    const older = { method: "totp", timestamp: CODE - 30 };

    const lastIsNewest = await read({ aal: "aal2", amr: [older, totp, otp] });
    const firstIsNewest = await read({ aal: "aal2", amr: [totp, older, otp] });

    expect(lastIsNewest.codeAt).toEqual(newest.codeAt);
    expect(firstIsNewest.codeAt).toEqual(newest.codeAt);
    expect((await read({ aal: "aal2", amr: [older, otp] })).codeAt).not.toEqual(newest.codeAt);
  });
});

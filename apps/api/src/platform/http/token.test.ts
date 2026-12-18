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

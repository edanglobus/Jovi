import { createLocalJWKSet, exportJWK, generateKeyPair, type JWTPayload, SignJWT } from "jose";
import { createSupabaseTokenVerifier, type TokenVerifier } from "../http";

const SUPABASE_URL = "https://test-project.supabase.co";

export interface SignedTokens {
  /** The real verifier, with this test's own public key. */
  verifyToken: TokenVerifier;
  /** A token as Supabase signs it, good for an hour from now. */
  sign(userId: string, claims?: JWTPayload): Promise<string>;
}

/** Signed tokens read by the real verifier, for tests of what a token's claims open (B680). */
export async function createSignedTokens(): Promise<SignedTokens> {
  const pair = await generateKeyPair("ES256");
  const jwk = { ...(await exportJWK(pair.publicKey)), kid: "k1", alg: "ES256" };
  return {
    verifyToken: createSupabaseTokenVerifier(SUPABASE_URL, createLocalJWKSet({ keys: [jwk] })),
    sign: (userId, claims = {}) =>
      new SignJWT({ role: "authenticated", businesses: {}, ...claims })
        .setProtectedHeader({ alg: "ES256", kid: "k1" })
        .setIssuer(`${SUPABASE_URL}/auth/v1`)
        .setAudience("authenticated")
        .setSubject(userId)
        .setIssuedAt()
        .setExpirationTime("1h")
        .sign(pair.privateKey),
  };
}

/** The claims of a session with a 2-step code entered at `codeAt`, next to the log in's own `otp`. */
export const codeClaims = (codeAt: Date): JWTPayload => {
  const timestamp = Math.floor(codeAt.getTime() / 1000);
  return {
    aal: "aal2",
    amr: [
      { method: "totp", timestamp },
      { method: "otp", timestamp: timestamp - 60 },
    ],
  };
};

/** The claims of a session that only logged in, with no 2-step code. */
export const noCodeClaims = (): JWTPayload => ({
  aal: "aal1",
  amr: [{ method: "otp", timestamp: Math.floor(Date.now() / 1000) }],
});

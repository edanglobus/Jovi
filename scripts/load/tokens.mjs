// The run's own signing key and one access token per seeded user, shaped like Supabase's.
// The private key lives only in this process and the runner: never print or upload it (B180).
import {
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  randomUUID,
  sign,
} from "node:crypto";

const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
/** Tokens stop working this long after the run should have ended. */
const GRACE_SECONDS = 600;

/** A new ES256 key pair for this run, and its JWKS (public key only). */
export async function makeRunKeys() {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const kid = `load-${randomUUID()}`;
  const { kty, crv, x, y } = publicKey.export({ format: "jwk" });
  return { privateKey, kid, jwks: { keys: [{ kty, crv, x, y, kid, alg: "ES256", use: "sig" }] } };
}

/** Run keys from a PEM private key (the `load` environment's key that a target API trusts). */
export async function runKeysFromPem(pem, kid) {
  const privateKey = createPrivateKey(pem);
  const { kty, crv, x, y } = createPublicKey(privateKey).export({ format: "jwk" });
  return { privateKey, kid, jwks: { keys: [{ kty, crv, x, y, kid, alg: "ES256", use: "sig" }] } };
}

/**
 * One user's access token, with the `businesses` claim the real token hook made for them.
 * @param {{ keys: Awaited<ReturnType<typeof makeRunKeys>>, user: { id: string },
 *   claims: { businesses?: unknown, businesses_truncated?: unknown }, supabaseUrl: string,
 *   runSeconds: number, now?: Date }} options
 */
export async function mintToken({ keys, user, claims, supabaseUrl, runSeconds, now = new Date() }) {
  const iat = Math.floor(now.getTime() / 1000);
  const payload = {
    iss: `${supabaseUrl.replace(/\/$/, "")}/auth/v1`,
    sub: user.id,
    aud: "authenticated",
    role: "authenticated",
    iat,
    exp: iat + runSeconds + GRACE_SECONDS,
    businesses: claims.businesses ?? {},
    ...(claims.businesses_truncated === true ? { businesses_truncated: true } : {}),
  };
  const head = part({ alg: "ES256", typ: "JWT", kid: keys.kid });
  const body = part(payload);
  const signature = sign("sha256", Buffer.from(`${head}.${body}`), {
    key: keys.privateKey,
    dsaEncoding: "ieee-p1363",
  });
  return `${head}.${body}.${signature.toString("base64url")}`;
}

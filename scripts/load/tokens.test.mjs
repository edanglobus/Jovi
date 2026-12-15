import assert from "node:assert/strict";
import { createPublicKey, verify } from "node:crypto";
import { describe, it } from "node:test";
import { makeRunKeys, mintToken } from "./tokens.mjs";

const supabaseUrl = "http://127.0.0.1:54321";
const now = new Date("2026-12-15T12:00:00Z");
const user = { id: "0193b6a0-0000-7000-8000-000000000001" };
const claims = { businesses: { "0193b6a0-0000-7000-8000-0000000000b1": ["job.create"] } };

function decode(part) {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
}

async function mint(keys, over = {}) {
  return mintToken({ keys, user, claims, supabaseUrl, runSeconds: 600, now, ...over });
}

describe("tokens", () => {
  it("mints a user's token as ES256 that verifies with the run's JWKS", async () => {
    const keys = await makeRunKeys();

    const token = await mint(keys);

    const [head, body, sig] = token.split(".");
    const header = decode(head);
    assert.equal(header.alg, "ES256");
    const jwk = keys.jwks.keys.find((k) => k.kid === header.kid);
    assert.ok(jwk, "kid is in the JWKS");
    const ok = verify(
      "sha256",
      Buffer.from(`${head}.${body}`),
      { key: createPublicKey({ key: jwk, format: "jwk" }), dsaEncoding: "ieee-p1363" },
      Buffer.from(sig, "base64url"),
    );
    assert.equal(ok, true);
  });

  it("mints sub the user id, role and aud authenticated, iss <SUPABASE_URL>/auth/v1 and the hook's businesses claim", async () => {
    const keys = await makeRunKeys();

    const payload = decode((await mint(keys)).split(".")[1]);

    assert.equal(payload.sub, user.id);
    assert.equal(payload.role, "authenticated");
    assert.equal(payload.aud, "authenticated");
    assert.equal(payload.iss, `${supabaseUrl}/auth/v1`);
    assert.deepEqual(payload.businesses, claims.businesses);
  });

  it("expires after the run length plus 10 minutes, not later", async () => {
    const keys = await makeRunKeys();

    const payload = decode((await mint(keys, { runSeconds: 480 })).split(".")[1]);

    assert.equal(payload.exp, Math.floor(now.getTime() / 1000) + 480 + 600);
  });

  it("puts the public key only in the run's JWKS (no d)", async () => {
    const keys = await makeRunKeys();

    const jwks = keys.jwks;

    assert.ok(jwks.keys.length >= 1);
    for (const key of jwks.keys) {
      assert.equal(key.d, undefined);
      assert.equal(key.kty, "EC");
      assert.equal(key.crv, "P-256");
    }
    assert.ok(!JSON.stringify(jwks).includes('"d"'));
  });
});

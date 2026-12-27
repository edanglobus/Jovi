// biome-ignore-all lint/suspicious/noConsole: throwaway proof script prints for run.sh
// Fresh keys for one run, as `export` lines for run.sh to eval. Never saved.
import { generateKeyPairSync, randomBytes, randomUUID, sign } from "node:crypto";

const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const jwk = {
  ...privateKey.export({ format: "jwk" }),
  kid: randomUUID(),
  alg: "ES256",
  use: "sig",
  key_ops: ["sign", "verify"],
};
const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const now = Math.floor(Date.now() / 1000);
// Stands in for the hosted secret key: this binary has no gateway that takes `sb_secret_` keys.
const data = `${part({ alg: "ES256", typ: "JWT", kid: jwk.kid })}.${part({ role: "service_role", iat: now, exp: now + 3600 })}`;
const admin = `${data}.${sign("sha256", Buffer.from(data), { key: privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url")}`;

console.log(`export GOTRUE_JWT_SECRET='${randomBytes(32).toString("hex")}'`);
console.log(`export GOTRUE_JWT_KEYS='${JSON.stringify([jwk])}'`);
console.log(`export ADMIN_JWT='${admin}'`);

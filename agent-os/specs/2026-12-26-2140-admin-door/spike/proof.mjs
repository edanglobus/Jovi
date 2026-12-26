// biome-ignore-all lint/suspicious/noConsole: throwaway proof script prints its findings
// biome-ignore-all lint/style/noProcessEnv: config comes from run.sh on purpose
// B680 spike: does a session the API makes (ADR 0015) reach aal2, and what is in its token after?
// Not production code. Prints one line per finding, never a token, a key or a TOTP secret.
import { execFileSync } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

const { API_EXTERNAL_URL: base, ADMIN_JWT: adminJwt, SPIKE_DB: database } = process.env;
if (!base?.startsWith("http://127.0.0.1:")) throw new Error("only runs against a local Auth");

const out = (tag, message) => console.log(`[${tag}] ${message}`);
const db = (sql) =>
  execFileSync("psql", ["-qXAt", "-v", "ON_ERROR_STOP=1", "-d", database, "-c", sql], {
    encoding: "utf8",
  }).trim();

async function call(path, { method = "POST", body, bearer } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, json: await response.json().catch(() => null) };
}
const admin = (path, options = {}) => call(`/admin${path}`, { ...options, bearer: adminJwt });
const claims = (jwt) => JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString());
const why = (answer) =>
  `${answer.status} ${answer.json?.error_code ?? answer.json?.msg ?? ""}`.trim();

/** RFC 6238, as an authenticator app does it: SHA-1, 30 seconds, 6 digits. */
function totp(secret, at = Date.now()) {
  const bits = [...secret]
    .map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0"))
    .join("");
  const key = Buffer.from(bits.match(/.{8}/g).map((byte) => Number.parseInt(byte, 2)));
  const step = Buffer.alloc(8);
  step.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const hash = createHmac("sha1", key).update(step).digest();
  const from = hash[19] & 15;
  return String((hash.readUInt32BE(from) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/** The real path of integrations/auth-session/supabase.ts: generate_link, then verify its hash. */
async function mint(user) {
  const link = await admin("/generate_link", { body: { type: "magiclink", email: user.email } });
  const session = await call("/verify", {
    body: { type: "magiclink", token_hash: link.json.hashed_token },
  });
  if (session.status !== 200) throw new Error(`mint: ${link.status} ${why(session)}`);
  return session.json;
}
async function newUser() {
  const email = `${randomUUID()}@login.invalid`;
  const made = await admin("/users", { body: { email, email_confirm: true } });
  if (made.status !== 200) throw new Error(`create user: ${why(made)}`);
  return { id: made.json.id, email };
}
const refresh = (token) =>
  call("/token?grant_type=refresh_token", { body: { refresh_token: token } });
const enroll = (session, name) =>
  call("/factors", {
    bearer: session.access_token,
    body: { factor_type: "totp", friendly_name: name },
  });
async function enterCode(session, factorId, code) {
  const challenge = await call(`/factors/${factorId}/challenge`, {
    bearer: session.access_token,
    body: {},
  });
  if (challenge.status !== 200) return challenge;
  return call(`/factors/${factorId}/verify`, {
    bearer: session.access_token,
    body: { challenge_id: challenge.json.id, code },
  });
}

// Times are shown as seconds after the start, so runs compare.
const start = Math.floor(Date.now() / 1000);
const show = (token) => {
  const c = claims(token);
  const amr = (c.amr ?? []).map((m) => `${m.method}@+${m.timestamp - start}s`).join(",");
  return `aal=${c.aal} amr=${amr} iat=+${c.iat - start}s session=${c.session_id.slice(0, 4)}`;
};
const totpTime = (token) => claims(token).amr?.find((m) => m.method === "totp")?.timestamp;
const sessionRow = (session) => {
  const id = claims(session.access_token).session_id;
  return db(`select coalesce((select s.aal::text || ' ' || coalesce((select string_agg(a.authentication_method || '@' ||
    (extract(epoch from a.updated_at)::bigint - ${start}), ',' order by a.authentication_method)
    from auth.mfa_amr_claims a where a.session_id = s.id), '-') from auth.sessions s where s.id = '${id}'), 'gone')`);
};

out("0", `Auth ${(await call("/health", { method: "GET" })).json.version}`);
const user = await newUser();
const business =
  db(`with u as (insert into identity.users (id, name) values ('${user.id}', 'Spike') returning id)
  select id from u`);
if (business !== user.id) throw new Error("no identity user");
db(`select set_config('request.jwt.claims', '{"sub":"${user.id}","role":"authenticated"}', false);
  select identity.create_business('${randomUUID()}', 'Spike Locks', 'America/New_York', 35::smallint)`);
const hookSaw = (token) => {
  const lists = Object.values(claims(token).businesses ?? {});
  return `hook claim: ${lists.length} business, ${lists[0]?.length ?? 0} keys`;
};

// 1. The code on a session the API made
const phone = await mint(user);
let web = await mint(user);
out("1", `minted: ${show(web.access_token)}; ${hookSaw(web.access_token)}`);
const factor = await enroll(web, "first");
out("1", `enroll TOTP -> ${why(factor)}, secret given: ${Boolean(factor.json.totp?.secret)}`);
const secret = factor.json.totp.secret;
out("1", `wrong code -> ${why(await enterCode(web, factor.json.id, "000000"))}`);
await sleep(3000);
const beforeCode = web;
const upgraded = await enterCode(web, factor.json.id, totp(secret));
if (upgraded.status !== 200) throw new Error(`verify: ${why(upgraded)}`);
web = upgraded.json;
out("1", `right code -> 200 ${show(web.access_token)}; ${hookSaw(web.access_token)}`);
out("1", `database row: ${sessionRow(web)}`);
out(
  "1",
  `same session as before the code: ${claims(web.access_token).session_id === claims(beforeCode.access_token).session_id}`,
);

// 2. Refresh
const codeAt = totpTime(web.access_token);
await sleep(3000);
let answer = await refresh(web.refresh_token);
out(
  "2",
  `refresh -> ${answer.status} ${show(answer.json.access_token)}; ${hookSaw(answer.json.access_token)}`,
);
out(
  "2",
  `time of the code changed by the refresh: ${totpTime(answer.json.access_token) !== codeAt}`,
);
web = answer.json;
await sleep(2000);
answer = await refresh(web.refresh_token);
web = answer.json;
out(
  "2",
  `second refresh, time of the code changed: ${totpTime(web.access_token) !== codeAt}; row: ${sessionRow(web)}`,
);

// 3. The other sessions of the same person
out(
  "3",
  `the person's other session (phone app, no code) after the code: ${sessionRow(phone)}; its refresh -> ${why(await refresh(phone.refresh_token))}`,
);
const later = await mint(user);
out("3", `a new log in after that: ${show(later.access_token)}`);
out(
  "3",
  `new log in without a code tries to add a second factor -> ${why(await enroll(later, "thief"))}`,
);
out(
  "3",
  `new log in without a code tries to remove the factor -> ${why(await call(`/factors/${factor.json.id}`, { method: "DELETE", bearer: later.access_token }))}`,
);

// 4. The refresh token kept from before the code (the web's cookie, B118)
const held = await mint(user);
const step = await enterCode(held, factor.json.id, totp(secret, Date.now() + 30_000));
out("4", `code entered on a new session -> ${why(step)}`);
if (step.status === 200) {
  const early = await refresh(held.refresh_token);
  out(
    "4",
    `refresh with the token from before the code, at once -> ${why(early)} ${early.status === 200 ? show(early.json.access_token) : ""}`,
  );
}
out("4", `the first web session after that code (it had a code): ${sessionRow(web)}`);

const cookie = await mint(user);
const typed = await enterCode(cookie, factor.json.id, totp(secret, Date.now() + 30_000));
await sleep(31_000);
const late = await refresh(cookie.refresh_token);
out(
  "4",
  `code entered -> ${why(typed)}; the token from before the code, 31 s later -> ${why(late)} ${late.status === 200 ? show(late.json.access_token) : ""}`,
);

// 5. A second code moves the time
const again = await enterCode(web, factor.json.id, totp(secret));
if (again.status === 200) {
  out(
    "5",
    `a new code on the same session -> 200 ${show(again.json.access_token)}; time moved: ${totpTime(again.json.access_token) > codeAt}`,
  );
  web = again.json;
} else out("5", `a new code on the same session -> ${why(again)}`);

const tries = {};
for (let i = 0; i < 25; i++) {
  const wrong = String((Number(totp(secret)) + 1 + i) % 1_000_000).padStart(6, "0");
  const { status } = await enterCode(web, factor.json.id, wrong);
  tries[status] = (tries[status] ?? 0) + 1;
}
out(
  "5",
  `25 wrong codes in a row -> ${JSON.stringify(tries)}; then the right one -> ${why(await enterCode(web, factor.json.id, totp(secret)))}`,
);

// 6. Two devices, then a lost one
const second = await enroll(web, "second");
const secondOn = await enterCode(web, second.json.id, totp(second.json.totp.secret));
out("6", `second device: enroll -> ${why(second)}, code -> ${why(secondOn)}`);
if (secondOn.status === 200) web = secondOn.json;
const list = await admin(`/users/${user.id}/factors`, { method: "GET" });
for (const f of list.json) await admin(`/users/${user.id}/factors/${f.id}`, { method: "DELETE" });
out(
  "6",
  `both factors deleted by an admin (as the dashboard does); session row: ${sessionRow(web)}`,
);
const orphan = await refresh(web.refresh_token);
out(
  "6",
  `refresh after that -> ${why(orphan)} ${orphan.status === 200 ? show(orphan.json.access_token) : ""}`,
);

// 7. Who can read the database's own record
const id = claims(web.access_token).session_id;
out(
  "7",
  `amr rows left for the session: ${db(`select count(*) from auth.mfa_amr_claims where session_id = '${id}'`)}`,
);

// biome-ignore-all lint/suspicious/noConsole: throwaway proof script prints its findings
// biome-ignore-all lint/style/noProcessEnv: config comes from env vars on purpose (no secrets in code)
// B43 auth spike: throwaway proof against a local Supabase Auth (GoTrue). Not production code.
// Config from env (see run.sh). Zero dependencies. Prints one line per finding.
import { execFileSync } from "node:child_process";
import { createPrivateKey, randomBytes, sign } from "node:crypto";

const { SUPABASE_URL, DATABASE_URL, PUBLISHABLE_KEY, SECRET_KEY, SERVICE_ROLE_KEY } = process.env;
for (const [k, v] of Object.entries({
  SUPABASE_URL,
  DATABASE_URL,
  PUBLISHABLE_KEY,
  SECRET_KEY,
  SERVICE_ROLE_KEY,
}))
  if (!v) throw new Error(`missing env ${k}`);

const host = new URL(SUPABASE_URL).hostname;
if (!["127.0.0.1", "localhost"].includes(host))
  throw new Error("proof.mjs only runs against a local stack");

const only = process.argv[2]; // optional: run one section, e.g. `a`
const out = (tag, msg) => console.log(`[${tag}] ${msg}`);
const db = (sql) =>
  execFileSync("psql", [DATABASE_URL, "-At", "-c", sql], { encoding: "utf8" }).trim();
const short = (o) => JSON.stringify(o).slice(0, 220);

async function call(path, { method = "POST", body, apikey = PUBLISHABLE_KEY, bearer } = {}) {
  const headers = { "content-type": "application/json", apikey };
  if (bearer) headers.authorization = `Bearer ${bearer}`;
  const r = await fetch(`${SUPABASE_URL}/auth/v1${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: r.status, json };
}
// Admin calls: the secret key goes in `apikey` only (sb_secret_ keys are not JWTs).
const admin = (path, o = {}) => call(`/admin${path}`, { ...o, apikey: SECRET_KEY });
const claims = (jwt) => JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString());
const phone = () => `+1555${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
const sessions = (uid) => Number(db(`select count(*) from auth.sessions where user_id='${uid}'`));
const tokens = (uid) =>
  Number(db(`select count(*) from auth.refresh_tokens where user_id='${uid}'`));
const lastOtp = (p) =>
  db(
    `select otp from public.spike_sms_sends where phone='${p.replace("+", "")}' or phone='${p}' order by id desc limit 1`,
  );

async function newUser() {
  const p = phone();
  const r = await admin("/users", { body: { phone: p, phone_confirm: true } });
  if (r.status !== 200) throw new Error(`create user failed ${r.status} ${short(r.json)}`);
  return { id: r.json.id, phone: p };
}

const sections = {
  async setup() {
    const u = await newUser();
    const row = db(
      `select coalesce(email,'<none>'), encrypted_password='' from auth.users where id='${u.id}'`,
    );
    out(
      "setup",
      `phone-only user created via admin API with the secret key; email/empty-password: ${row}`,
    );
    const prov = await call("/settings", { method: "GET" });
    out(
      "setup",
      `providers: email=${prov.json.external?.email} phone=${prov.json.external?.phone}`,
    );
  },

  // a. admin generate_link + verify
  async a() {
    const u = await newUser();
    for (const type of ["magiclink", "recovery", "signup", "invite", "email_change_new"]) {
      const r = await admin("/generate_link", {
        body: {
          type,
          ...(type === "signup" ? { password: "x".repeat(12) } : {}),
          email: undefined,
          phone: u.phone,
        },
      });
      out("a", `generate_link type=${type} with phone only -> ${r.status} ${short(r.json)}`);
    }
    const r = await admin("/generate_link", {
      body: { type: "magiclink", email: "spike@example.test" },
    });
    out(
      "a",
      `generate_link magiclink for an email that is not on the user -> ${r.status} ${short(r.json)} (users with email now: ${db("select count(*) from auth.users where email is not null")})`,
    );
  },
  // a2. same, but give the user a temporary email first (breaks "no email in auth.users")
  async a2() {
    const u = await newUser();
    const email = `spike-${randomBytes(4).toString("hex")}@example.test`;
    const s = await admin(`/users/${u.id}`, {
      method: "PUT",
      body: { email, email_confirm: true },
    });
    out("a2", `temporary email on the phone user -> ${s.status}`);
    const g = await admin("/generate_link", { body: { type: "magiclink", email } });
    out("a2", `generate_link -> ${g.status} has email_otp=${Boolean(g.json.email_otp)}`);
    const v = await call("/verify", {
      body: { type: "magiclink", email, token: g.json.email_otp },
    });
    out(
      "a2",
      `verify with email provider OFF -> ${v.status} ${v.status === 200 ? `session! user ${v.json.user?.id}` : short(v.json)}`,
    );
    const v2 = await call("/verify", { body: { type: "email", email, token: g.json.email_otp } });
    out("a2", `verify type=email -> ${v2.status} ${short(v2.json)}`);
    const g2 = await admin("/generate_link", { body: { type: "magiclink", email } });
    const vt = await call("/verify", {
      body: { type: "magiclink", token_hash: g2.json.hashed_token },
    });
    out(
      "a2",
      `verify with token_hash -> ${vt.status} ${vt.status === 200 ? `session! hook claim=${claims(vt.json.access_token).spike_hook}` : short(vt.json)}`,
    );
    await admin(`/users/${u.id}`, { method: "PUT", body: { email: "" } });
    out(
      "a2",
      `email left on auth.users? ${db(`select coalesce(email,'<none>') from auth.users where id='${u.id}'`)}`,
    );
  },

  // b. API signs its own ES256 JWT (stand-in for an imported signing key: the local stack's own key)
  async b() {
    const u = await newUser();
    const env = execFileSync(
      "docker",
      ["inspect", "supabase_auth_spike", "--format", "{{range .Config.Env}}{{println .}}{{end}}"],
      { encoding: "utf8" },
    );
    const jwk = JSON.parse(
      env
        .split("\n")
        .find((l) => l.startsWith("GOTRUE_JWT_KEYS="))
        .slice(16),
    )[0];
    const key = createPrivateKey({ key: jwk, format: "jwk" });
    const mint = (extra) => {
      const h = { alg: "ES256", typ: "JWT", kid: jwk.kid };
      const now = Math.floor(Date.now() / 1000);
      const pl = {
        iss: `${SUPABASE_URL}/auth/v1`,
        aud: "authenticated",
        sub: u.id,
        role: "authenticated",
        iat: now,
        exp: now + 3600,
        phone: u.phone,
        ...extra,
      };
      const b = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
      const data = `${b(h)}.${b(pl)}`;
      return `${data}.${sign("sha256", Buffer.from(data), { key, dsaEncoding: "ieee-p1363" }).toString("base64url")}`;
    };
    const before = [sessions(u.id), tokens(u.id)];
    const j1 = mint({});
    const r1 = await call("/user", { method: "GET", bearer: j1 });
    out(
      "b",
      `own JWT, no session_id: GoTrue /user -> ${r1.status} ${r1.status === 200 ? "accepted" : short(r1.json)}`,
    );
    const j2 = mint({ session_id: crypto.randomUUID(), amr: [{ method: "otp", timestamp: 1 }] });
    const r2 = await call("/user", { method: "GET", bearer: j2 });
    out("b", `own JWT, made-up session_id: /user -> ${r2.status} ${short(r2.json)}`);
    out(
      "b",
      `auth.sessions and refresh_tokens rows before/after: ${before} -> ${[sessions(u.id), tokens(u.id)]} (own JWT has no session row, no refresh token)`,
    );
    out(
      "b",
      `hook claim in own JWT: ${claims(j1).spike_hook ?? "absent (hook never ran, API would have to add businesses itself)"}`,
    );
    db(`delete from auth.sessions where user_id='${u.id}'`);
    const r3 = await call("/user", { method: "GET", bearer: j1 });
    out(
      "b",
      `after B29-style revoke (delete sessions+tokens): own JWT -> ${r3.status} ${r3.status === 200 ? "STILL VALID until exp (revocation does not cover it)" : short(r3.json)}`,
    );
  },

  // c. random one-time password set by admin, then password sign-in
  async c() {
    const u = await newUser();
    const setPw = (pw, extra = {}) =>
      admin(`/users/${u.id}`, { method: "PUT", body: { password: pw, ...extra } });
    const pw = randomBytes(32).toString("base64url");
    let r = await setPw(pw);
    out("c", `admin sets random password (secret key) -> ${r.status}`);
    const t = await call("/token?grant_type=password", { body: { phone: u.phone, password: pw } });
    out(
      "c",
      `password sign-in with publishable key -> ${t.status}; sessions=${sessions(u.id)} refresh_tokens=${tokens(u.id)} hook claim=${t.json.access_token ? claims(t.json.access_token).spike_hook : "n/a"} amr=${t.json.access_token ? JSON.stringify(claims(t.json.access_token).amr) : ""}`,
    );
    // the shape.md rule: a trigger refuses any write of a password hash in auth.users
    db(`create or replace function public.spike_refuse_pw() returns trigger language plpgsql as $$ begin
      if new.encrypted_password is distinct from old.encrypted_password then raise exception 'password hash writes are refused'; end if; return new; end $$;
      drop trigger if exists spike_refuse_pw on auth.users;
      create trigger spike_refuse_pw before update on auth.users for each row execute function public.spike_refuse_pw();`);
    r = await setPw(randomBytes(32).toString("base64url"));
    out(
      "c",
      `with the shape.md trigger on: admin sets password -> ${r.status} ${short(r.json)}  (CONFLICT)`,
    );
    // client with a session sets its own password (what the trigger is for)
    const own = await call("/user", {
      method: "PUT",
      bearer: t.json.access_token,
      body: { password: randomBytes(16).toString("hex") },
    });
    out("c", `with the trigger on: client with a session sets its password -> ${own.status}`);
    // narrower rule: allow the write only when the same update carries an app_metadata marker (admin API only)
    db(`create or replace function public.spike_refuse_pw() returns trigger language plpgsql as $$ begin
      if new.encrypted_password is distinct from old.encrypted_password
         and coalesce(new.raw_app_meta_data->>'jovi_pw_marker','') = coalesce(old.raw_app_meta_data->>'jovi_pw_marker','') then
        raise exception 'password hash writes are refused'; end if; return new; end $$;`);
    const marker = randomBytes(8).toString("hex");
    r = await setPw(randomBytes(32).toString("base64url"), {
      app_metadata: { jovi_pw_marker: marker },
    });
    out(
      "c",
      `narrow trigger (hash change must come with a new app_metadata marker): admin password+marker in one call -> ${r.status} ${r.status === 200 ? "ok" : short(r.json)}`,
    );
    const own2 = await call("/user", {
      method: "PUT",
      bearer: t.json.access_token,
      body: { password: randomBytes(16).toString("hex") },
    });
    out(
      "c",
      `narrow trigger: client with a session sets its password -> ${own2.status} ${own2.status === 200 ? "ALLOWED (hole)" : "refused (good)"}`,
    );
    const guess = await call("/token?grant_type=password", {
      body: { phone: u.phone, password: "wrong-guess-123456" },
    });
    out(
      "c",
      `a client guessing the random password -> ${guess.status} ${guess.json.error_code ?? ""}`,
    );
    db(`drop trigger if exists spike_refuse_pw on auth.users`);
  },

  // e. hook-delivered OTP: API triggers phone OTP, the Send SMS hook hands it the code, API verifies it
  async e() {
    const u = await newUser();
    const t0 = Date.now();
    const o = await call("/otp", { body: { phone: u.phone, create_user: false } });
    out("e", `POST /otp with publishable key only -> ${o.status} ${short(o.json)}`);
    const code = lastOtp(u.phone);
    out("e", `Send SMS hook saw the code (len ${code.length}); no SMS left the machine`);
    const v = await call("/verify", { body: { type: "sms", phone: u.phone, token: code } });
    out(
      "e",
      `POST /verify with that code -> ${v.status}; sessions=${sessions(u.id)} refresh_tokens=${tokens(u.id)} hook claim=${v.json.access_token ? claims(v.json.access_token).spike_hook : "n/a"} amr=${v.json.access_token ? JSON.stringify(claims(v.json.access_token).amr) : ""} (${Date.now() - t0} ms)`,
    );
    const o2 = await call("/otp", { body: { phone: u.phone, create_user: false } });
    out(
      "e",
      `second /otp right after -> ${o2.status} ${short(o2.json)} (max_frequency is 5s locally, 60s hosted default)`,
    );
    const o3 = await call("/otp", { body: { phone: phone(), create_user: false } });
    out(
      "e",
      `/otp for a phone that has no user and create_user=false -> ${o3.status} ${short(o3.json)}`,
    );
    // revocation covers it
    const rt = v.json.refresh_token;
    db(`delete from auth.sessions where user_id='${u.id}'`);
    const rf = await call("/token?grant_type=refresh_token", { body: { refresh_token: rt } });
    out(
      "e",
      `B29-style revoke then refresh -> ${rf.status} ${rf.status === 200 ? "STILL WORKS" : "refused (revocation covers it)"}`,
    );
  },

  // f. does GoTrue count wrong tries per code?
  async f() {
    const u = await newUser();
    await call("/otp", { body: { phone: u.phone, create_user: false } });
    const code = lastOtp(u.phone);
    const wrong = (c) => String((Number(c) + 1) % 1000000).padStart(6, "0");
    const res = [];
    for (let i = 0; i < 12; i++)
      res.push(
        (await call("/verify", { body: { type: "sms", phone: u.phone, token: wrong(code) } }))
          .status,
      );
    out(
      "f",
      `12 wrong codes in a row -> statuses ${[...new Set(res)]} (429 would mean a limit hit)`,
    );
    const v = await call("/verify", { body: { type: "sms", phone: u.phone, token: code } });
    out(
      "f",
      `then the right code -> ${v.status} ${v.status === 200 ? "STILL WORKS: GoTrue has no per-code try cap" : short(v.json)}`,
    );
  },

  // g. a client calls /otp directly (anon key). The hook only lets API-made requests through (ticket).
  async g() {
    const u = await newUser();
    db(`create table if not exists public.spike_tickets (phone text primary key, at timestamptz not null default now());
      create or replace function public.send_sms_hook(event jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
      declare p text := event->'user'->>'phone';
      begin
        delete from public.spike_tickets where phone = p and at > now() - interval '10 seconds';
        if not found then
          return jsonb_build_object('error', jsonb_build_object('http_code', 429, 'message', 'sms login goes through the API'));
        end if;
        insert into public.spike_sms_sends (phone, otp) values (p, event->'sms'->>'otp');
        return '{}'::jsonb;
      end $$;
      grant select, insert, delete on public.spike_tickets to supabase_auth_admin;`);
    const snap = () =>
      db(
        `select concat_ws('|', coalesce(left(recovery_token,6),''), coalesce(recovery_sent_at::text,''), coalesce(left(confirmation_token,6),''), coalesce(confirmation_sent_at::text,''), coalesce(left(phone_change_token,6),'')) from auth.users where id='${u.id}'`,
      );
    const before = snap();
    const direct = await call("/otp", { body: { phone: u.phone, create_user: false } });
    out("g", `client calls /otp with no API ticket -> ${direct.status} ${short(direct.json)}`);
    out(
      "g",
      `token columns changed by that call? ${before === snap() ? "NO (nothing to guess)" : `YES: ${before} -> ${snap()} (a stored code exists even though the hook refused)`}`,
    );
    await new Promise((r) => setTimeout(r, 5500));
    db(
      `insert into public.spike_tickets (phone) values ('${u.phone.replace("+", "")}') on conflict (phone) do update set at = now()`,
    );
    const viaApi = await call("/otp", { body: { phone: u.phone, create_user: false } });
    const code = lastOtp(u.phone);
    out(
      "g",
      `API ticket then /otp -> ${viaApi.status}; hook handed the API code len ${code.length}`,
    );
    const v = await call("/verify", { body: { type: "sms", phone: u.phone, token: code } });
    out(
      "g",
      `API verifies it -> ${v.status} session=${Boolean(v.json.access_token)} sessions=${sessions(u.id)}`,
    );
    db(`create or replace function public.send_sms_hook(event jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
      begin insert into public.spike_sms_sends (phone, otp) values (event->'user'->>'phone', event->'sms'->>'otp'); return '{}'::jsonb; end $$;`);
  },

  // h. shared limits: can client noise (refused /otp, wrong /verify) starve the API's own logins?
  async h() {
    db(`create or replace function public.send_sms_hook(event jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
      declare p text := event->'user'->>'phone';
      begin
        delete from public.spike_tickets where phone = p and at > now() - interval '10 seconds';
        if not found then return jsonb_build_object('error', jsonb_build_object('http_code', 429, 'message', 'sms login goes through the API')); end if;
        insert into public.spike_sms_sends (phone, otp) values (p, event->'sms'->>'otp'); return '{}'::jsonb; end $$;`);
    const users = [];
    for (let i = 0; i < 40; i++) users.push(await newUser());
    const codes = new Map();
    for (const u of users) {
      const r = await call("/otp", { body: { phone: u.phone, create_user: false } });
      codes.set(r.status, (codes.get(r.status) ?? 0) + 1);
    }
    out(
      "h",
      `40 refused client /otp calls to 40 different users -> statuses ${JSON.stringify([...codes])}`,
    );
    const u = users[0];
    await new Promise((r) => setTimeout(r, 5500));
    db(
      `insert into public.spike_tickets (phone) values ('${u.phone.replace("+", "")}') on conflict (phone) do update set at = now()`,
    );
    const ok = await call("/otp", { body: { phone: u.phone, create_user: false } });
    out(
      "h",
      `then the API's own ticketed /otp -> ${ok.status} ${short(ok.json)} ${ok.status === 429 ? "(STARVED by the project-wide SMS hourly limit; raise it in Auth settings)" : "(not starved)"}`,
    );
    const vs = new Map();
    for (let i = 0; i < 40; i++) {
      const r = await call("/verify", { body: { type: "sms", phone: u.phone, token: "000000" } });
      vs.set(r.status, (vs.get(r.status) ?? 0) + 1);
    }
    out(
      "h",
      `40 wrong /verify calls from one IP -> statuses ${JSON.stringify([...vs])} (429 = per-IP verify limit; every API login shares the API's IP)`,
    );
    db(`create or replace function public.send_sms_hook(event jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
      begin insert into public.spike_sms_sends (phone, otp) values (event->'user'->>'phone', event->'sms'->>'otp'); return '{}'::jsonb; end $$;`);
  },

  // a3. the winner: a placeholder (not personal) email on the phone user, then generate_link + verify
  async a3() {
    const u = await newUser();
    const email = `${u.id}@login.invalid`; // placeholder only: never a real address, never shown
    const r = await admin(`/users/${u.id}`, {
      method: "PUT",
      body: { email, email_confirm: true },
    });
    out("a3", `set placeholder email -> ${r.status}`);
    const mint = async (key = SECRET_KEY) => {
      const g = await call("/admin/generate_link", {
        apikey: key,
        bearer: key === SECRET_KEY ? undefined : key,
        body: { type: "magiclink", email },
      });
      if (g.status !== 200) return { g };
      const v = await call("/verify", {
        body: { type: "magiclink", token_hash: g.json.hashed_token },
      });
      return { g, v };
    };
    const t0 = Date.now();
    let m = await mint();
    const c = m.v.json.access_token ? claims(m.v.json.access_token) : {};
    out(
      "a3",
      `mint with secret key -> link ${m.g.status}, verify ${m.v.status}; same user=${m.v.json.user?.id === u.id}; ${Date.now() - t0} ms`,
    );
    out(
      "a3",
      `session row=${sessions(u.id)} refresh token=${tokens(u.id)} hook claim=${c.spike_hook} amr=${JSON.stringify(c.amr)} aal=${c.aal} email claim=${c.email}`,
    );
    out(
      "a3",
      `auth.users after: phone=${db(`select phone from auth.users where id='${u.id}'`)} email=${db(`select email from auth.users where id='${u.id}'`)} password hash empty=${db(`select encrypted_password='' from auth.users where id='${u.id}'`)}`,
    );
    const again = await call("/verify", {
      body: { type: "magiclink", token_hash: m.g.json.hashed_token },
    });
    out("a3", `same link used twice -> ${again.status} (one-time)`);
    const rf = await call("/token?grant_type=refresh_token", {
      body: { refresh_token: m.v.json.refresh_token },
    });
    out("a3", `refresh works -> ${rf.status}`);
    db(
      `delete from auth.refresh_tokens where user_id='${u.id}'; delete from auth.sessions where user_id='${u.id}'`,
    );
    const rf2 = await call("/token?grant_type=refresh_token", {
      body: { refresh_token: rf.json.refresh_token },
    });
    const us = await call("/user", { method: "GET", bearer: rf.json.access_token });
    out(
      "a3",
      `B29-style revoke: refresh -> ${rf2.status}; old access token /user -> ${us.status} (session row gone)`,
    );
    // the legacy service_role JWT also works
    m = await mint(SERVICE_ROLE_KEY);
    out("a3", `mint with legacy service_role JWT -> link ${m.g.status}, verify ${m.v?.status}`);
    // client-side attempts with only the publishable key
    const cg = await call("/admin/generate_link", { body: { type: "magiclink", email } });
    out("a3", `generate_link with the publishable key -> ${cg.status} ${short(cg.json)}`);
    const co = await call("/otp", { body: { email, create_user: false } });
    out(
      "a3",
      `client asks for an email OTP/magic link (provider off) -> ${co.status} ${short(co.json)}`,
    );
    const cp = await call("/user", {
      method: "PUT",
      bearer: m.v.json.access_token,
      body: { email: "someone@example.test" },
    });
    out("a3", `client with a session changes its email -> ${cp.status} ${short(cp.json)}`);
    const statuses = new Map();
    const t1 = Date.now();
    for (let i = 0; i < 60; i++) {
      const x = await mint();
      const k = `${x.g.status}/${x.v?.status}`;
      statuses.set(k, (statuses.get(k) ?? 0) + 1);
    }
    out(
      "a3",
      `60 mints in a row from one IP -> ${JSON.stringify([...statuses])} in ${Date.now() - t1} ms (429 would show a per-IP limit)`,
    );
  },

  // i. phone provider OFF in Auth (run against a stack with it off): clients lose /otp and phone signup,
  //    the API still creates phone users and mints sessions with the secret key
  async i() {
    const prov = await call("/settings", { method: "GET" });
    out("i", `phone provider enabled: ${prov.json.external?.phone}`);
    const p = phone();
    const o = await call("/otp", { body: { phone: p } });
    out("i", `client /otp for a new phone -> ${o.status} ${short(o.json)}`);
    const su = await call("/signup", {
      body: { phone: p, password: randomBytes(12).toString("hex") },
    });
    out("i", `client /signup with a phone -> ${su.status} ${short(su.json)}`);
    const u = await newUser();
    out("i", `admin creates a confirmed phone user -> ok (${u.id})`);
    const email = `${u.id}@login.invalid`;
    await admin(`/users/${u.id}`, { method: "PUT", body: { email, email_confirm: true } });
    const g = await admin("/generate_link", { body: { type: "magiclink", email } });
    const v = await call("/verify", {
      body: { type: "magiclink", token_hash: g.json.hashed_token },
    });
    out(
      "i",
      `mint -> link ${g.status}, verify ${v.status}, hook claim=${v.json.access_token ? claims(v.json.access_token).spike_hook : "n/a"}, session rows=${sessions(u.id)}`,
    );
    const pw = await call("/token?grant_type=password", {
      body: { phone: u.phone, password: "guess-guess-guess" },
    });
    out("i", `client password sign-in with a phone -> ${pw.status} ${short(pw.json)}`);
    const pe = await call("/token?grant_type=password", {
      body: { email, password: "guess-guess-guess" },
    });
    out(
      "i",
      `client password sign-in with the placeholder email -> ${pe.status} ${pe.json.error_code ?? ""}`,
    );
  },

  // j. one admin call makes the whole user: confirmed phone plus placeholder email (new person, after the API checked the SMS code)
  async j() {
    const p = phone();
    const email = `${crypto.randomUUID()}@login.invalid`;
    const c = await admin("/users", {
      body: { phone: p, phone_confirm: true, email, email_confirm: true },
    });
    out(
      "j",
      `create user with phone + placeholder email in one call -> ${c.status} ${c.status === 200 ? "ok" : short(c.json)}`,
    );
    const id = c.json.id;
    out(
      "j",
      `auth.identities providers: ${db(`select string_agg(provider, ',' order by provider) from auth.identities where user_id='${id}'`)}; phone_confirmed=${db(`select phone_confirmed_at is not null from auth.users where id='${id}'`)}`,
    );
    const g = await admin("/generate_link", { body: { type: "magiclink", email } });
    const v = await call("/verify", {
      body: { type: "magiclink", token_hash: g.json.hashed_token },
    });
    out(
      "j",
      `first mint for the new user -> ${g.status}/${v.status}, session rows=${sessions(id)}`,
    );
    const dup = await admin("/users", { body: { phone: p, phone_confirm: true } });
    out(
      "j",
      `second create with the same phone -> ${dup.status} ${short(dup.json)} (phone is unique; the API looks the user up first)`,
    );
    const bad = await admin("/generate_link", {
      body: { type: "magiclink", email: `${crypto.randomUUID()}@login.invalid` },
    });
    out(
      "j",
      `PITFALL: generate_link for an email nobody has -> ${bad.status}; creates a stray user: ${db(`select count(*) from auth.users where id='${bad.json.id}' and phone is null`)} row with no phone (adapter must only mint for emails it just read from a user row)`,
    );
  },

  // k. needs the repo's migrations applied to this stack and the hook set to identity.custom_access_token_hook
  //    (see README.md). Proves the REAL hook runs on a minted session and the phone-sync trigger copes with the placeholder email.
  async k() {
    const p = phone();
    const email = `${crypto.randomUUID()}@login.invalid`;
    const c = await admin("/users", {
      body: { phone: p, phone_confirm: true, email, email_confirm: true },
    });
    const id = c.json.id;
    out(
      "k",
      `user created -> ${c.status} (the identity.users row comes later, from identity.create_business)`,
    );
    const biz = crypto.randomUUID();
    db(`begin; set local role jovi_api; select set_config('request.jwt.claims', '{"sub":"${id}","role":"authenticated"}', true);
      select identity.create_business('${biz}', 'Spike Locksmith', 'America/Chicago', 40::smallint); commit;`);
    const g = await admin("/generate_link", { body: { type: "magiclink", email } });
    const v = await call("/verify", {
      body: { type: "magiclink", token_hash: g.json.hashed_token },
    });
    const cl = v.json.access_token ? claims(v.json.access_token) : {};
    out(
      "k",
      `mint -> ${g.status}/${v.status}; real hook claim 'businesses' keys: ${JSON.stringify(Object.keys(cl.businesses ?? {}))} (expected [${biz}])`,
    );
    out("k", `amr=${JSON.stringify(cl.amr)} session rows=${sessions(id)}`);
  },
};

for (const [name, fn] of Object.entries(sections))
  if (!only || only === name) {
    out(name, "---");
    await fn();
  }

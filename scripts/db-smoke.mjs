// Smoke check after migrations reach a hosted Supabase project (db-migrate.yml).
// Each check prints "ok", "warn" or "fail" and its name, never a value: env values are secrets.
// Spec: agent-os/specs/2026-12-14-1845-dev-database-migrations.
import { execFile } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

const NAMES = [
  "SUPABASE_URL",
  "DATABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SECRET_KEY",
  "SUPABASE_ACCESS_TOKEN",
];
const HOOK_URI = "pg-functions://postgres/identity/custom_access_token_hook";

/**
 * One row per table of Auth that `platform.check_admin` reads and its owner can't: no such column, no
 * grant, or RLS that would hide the rows. Then the admin page stays shut for everyone (B680).
 */
export const ADMIN_CODE_QUERY = `
with needed (tab, col) as (values
  ('auth.mfa_factors', 'id'), ('auth.mfa_factors', 'user_id'), ('auth.mfa_factors', 'factor_type'), ('auth.mfa_factors', 'status'),
  ('auth.mfa_amr_claims', 'session_id'), ('auth.mfa_amr_claims', 'authentication_method'),
  ('auth.mfa_amr_claims', 'updated_at'),
  ('auth.sessions', 'id'), ('auth.sessions', 'user_id'), ('auth.sessions', 'aal'), ('auth.sessions', 'not_after'),
  ('auth.sessions', 'factor_id'), ('auth.users', 'id'), ('auth.users', 'banned_until')
), reader as (
  select r.oid, r.rolsuper or r.rolbypassrls as skips_rls from pg_roles r
   where r.oid = (select proowner from pg_proc where oid = 'platform.check_admin(uuid)'::regprocedure)
)
select distinct n.tab from needed n cross join reader r
  left join pg_class c on c.oid = to_regclass(n.tab)
  left join pg_attribute a on a.attrelid = c.oid and a.attname = n.col and not a.attisdropped
 where a.attnum is null
    or not has_schema_privilege(r.oid, 'auth', 'usage')
    or not has_column_privilege(r.oid, c.oid, a.attnum, 'select')
    or (c.relrowsecurity and not r.skips_rls and not (pg_has_role(r.oid, c.relowner, 'usage') and not c.relforcerowsecurity))
 order by 1`;

/** <ref> of https://<ref>.supabase.co, or "" for any other host. */
export function projectRef(url) {
  try {
    return new URL(url).hostname.match(/^([a-z0-9]+)\.supabase\.co$/)?.[1] ?? "";
  } catch {
    return "";
  }
}

/** Schemas our migrations create, each once. Only these must have RLS on every table. */
export function createdSchemas(sqlTexts) {
  const names = sqlTexts.flatMap((sql) =>
    [...sql.matchAll(/^\s*create schema (?:if not exists )?([a-z_][a-z0-9_]*)/gim)].map((m) =>
      m[1].toLowerCase(),
    ),
  );
  return [...new Set(names)];
}

/** Versions of local migration files that the remote history does not have. */
export function missingMigrations(fileNames, applied) {
  const done = new Set(applied);
  return fileNames.map((name) => name.split("_")[0]).filter((version) => !done.has(version));
}

/** psql settings from a url, so the password never shows in argv or logs. */
export function pgEnv(databaseUrl) {
  const url = new URL(databaseUrl);
  return {
    PGHOST: url.hostname,
    PGPORT: url.port || "5432",
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: decodeURIComponent(url.pathname.slice(1)) || "postgres",
    PGSSLMODE: "require",
  };
}

/** Runs every check. Returns true when none failed (warnings pass). */
export async function runSmoke({ env, files, sql, fetch, log }) {
  // Real values are long; a short one would blank out ordinary words.
  const values = [...NAMES, "GOOGLE_MAPS_API_KEY"].map((name) => env[name]);
  try {
    values.push(pgEnv(env.DATABASE_URL).PGPASSWORD);
  } catch {
    // Not a url: the settings check reports it; there is no password to hide.
  }
  const secrets = values.filter((value) => value?.length >= 8);
  const hide = (text) => secrets.reduce((out, value) => out.split(value).join("***"), String(text));
  let ok = true;
  const say = (state, name, detail = "") => {
    if (state === "fail") ok = false;
    log(hide(`${state} ${name}${detail ? `: ${detail}` : ""}`));
  };
  const check = async (name, run) => {
    try {
      const result = await run();
      say(result?.state ?? "ok", name, result?.detail);
    } catch (error) {
      say("fail", name, error instanceof Error ? error.message : "error");
    }
  };

  const missing = NAMES.filter((name) => !env[name]);
  say(
    missing.length ? "fail" : "ok",
    "settings",
    missing.length ? `not set: ${missing.join(", ")}` : "",
  );
  if (missing.length) return false;
  // The secret key goes to this host, and it is a plain variable: only Supabase may get it.
  const ref = projectRef(env.SUPABASE_URL);
  if (!env.SUPABASE_URL.startsWith("https://") || !ref) {
    say("fail", "supabase url", "must be https://<ref>.supabase.co");
    return false;
  }

  const base = env.SUPABASE_URL.replace(/\/+$/, "");
  const status = async (path, key) =>
    (await fetch(`${base}${path}`, { headers: { apikey: key } })).status;
  const expect200 = (code) =>
    code === 200 ? undefined : { state: "fail", detail: `status ${code}` };

  await check("key kinds", () =>
    env.SUPABASE_PUBLISHABLE_KEY.startsWith("sb_secret_") ||
    !env.SUPABASE_SECRET_KEY.startsWith("sb_secret_")
      ? { state: "fail", detail: "publishable must not be sb_secret_, secret must be sb_secret_" }
      : undefined,
  );
  await check("migrations", async () => {
    const applied = await sql("select version from supabase_migrations.schema_migrations");
    const gone = missingMigrations(Object.keys(files), applied);
    return gone.length ? { state: "fail", detail: `not applied: ${gone.join(", ")}` } : undefined;
  });
  await check("api role", async () =>
    (await sql("select 1 from pg_roles where rolname = 'jovi_api'")).length
      ? undefined
      : { state: "fail", detail: "role jovi_api is missing" },
  );
  await check("rls", async () => {
    // Safe to put in SQL: createdSchemas only matches plain names ([a-z_][a-z0-9_]*). Keep it so.
    const schemas = createdSchemas(Object.values(files))
      .map((s) => `'${s}'`)
      .join(", ");
    if (!schemas) return undefined;
    const open = await sql(
      `select n.nspname || '.' || c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind in ('r', 'p') and not c.relrowsecurity and n.nspname in (${schemas}) order by 1`,
    );
    return open.length ? { state: "fail", detail: `RLS off: ${open.join(", ")}` } : undefined;
  });
  await check("admin code", async () => {
    const unreadable = await sql(ADMIN_CODE_QUERY);
    return unreadable.length
      ? { state: "fail", detail: `the admin door can't read ${unreadable.join(", ")}` }
      : undefined;
  });
  await check("auth", async () =>
    expect200(await status("/auth/v1/health", env.SUPABASE_PUBLISHABLE_KEY)),
  );
  await check("jwks", async () => {
    const res = await fetch(`${base}/auth/v1/.well-known/jwks.json`, {
      headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY },
    });
    if (res.status !== 200) return { state: "fail", detail: `status ${res.status}` };
    const body = await res.json();
    return body?.keys?.length ? undefined : { state: "fail", detail: "no signing keys" };
  });
  await check("secret key", async () =>
    expect200(await status("/auth/v1/admin/users?per_page=1", env.SUPABASE_SECRET_KEY)),
  );
  await check("token hook", async () => {
    const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/config/auth`, {
      headers: { Authorization: `Bearer ${env.SUPABASE_ACCESS_TOKEN}` },
    });
    // Only this check uses the token, so a refused token warns: the database itself is fine.
    if (res.status !== 200) {
      return {
        state: "warn",
        detail: `access token refused (status ${res.status}), hook not checked`,
      };
    }
    const auth = await res.json();
    const on =
      auth?.hook_custom_access_token_enabled === true &&
      (auth.hook_custom_access_token_uri === undefined ||
        auth.hook_custom_access_token_uri === HOOK_URI);
    return on
      ? undefined
      : { state: "fail", detail: `turn on Auth Hooks > Custom access token: ${HOOK_URI}` };
  });
  // Presence only: the key is never sent anywhere from here. Not needed by the database.
  await check("maps key", () =>
    env.GOOGLE_MAPS_API_KEY
      ? undefined
      : { state: "warn", detail: "GOOGLE_MAPS_API_KEY not set (address autocomplete, B82)" },
  );
  return ok;
}

/** Real psql: settings by env, one column per row, stops on the first error. */
function psql(databaseUrl) {
  const run = promisify(execFile);
  return async (query) => {
    const { stdout } = await run("psql", ["-X", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-c", query], {
      env: { ...process.env, ...pgEnv(databaseUrl) },
    }).catch((error) => {
      // stderr names the problem; the url and password were never in argv.
      throw new Error(
        String(error.stderr || "psql failed")
          .trim()
          .split("\n")[0],
      );
    });
    return stdout.split("\n").filter(Boolean);
  };
}

const isMain = import.meta.url === pathToFileURL(process.argv[1] ?? "").href;
if (isMain) {
  const dir = new URL("../supabase/migrations/", import.meta.url);
  const files = Object.fromEntries(
    readdirSync(dir)
      .filter((name) => /^\d+_.+\.sql$/.test(name))
      .sort()
      .map((name) => [name, readFileSync(new URL(name, dir), "utf8")]),
  );
  const env = process.env;
  const ok = await runSmoke({
    env,
    files,
    sql: env.DATABASE_URL ? psql(env.DATABASE_URL) : async () => [],
    fetch: (url, init) => fetch(url, init),
    log: (line) => process.stdout.write(`${line}\n`),
  });
  process.exit(ok ? 0 : 1);
}

// Exit plan (B181): which Supabase-only parts our migrations lean on. Fails on a new part, a
// stale list entry, a part plain Postgres can't get from the stub, or a part with no line in the
// move checklist (infra/README.md). Prints names and file names only, never SQL.
// Spec: agent-os/specs/2026-12-15-1950-exit-plan
import { readdirSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const SCHEMAS = [
  "auth",
  "storage",
  "cron",
  "realtime",
  "vault",
  "pgsodium",
  "graphql",
  "graphql_public",
  "supabase_functions",
  "extensions",
];
const PUBLICATION = "supabase_realtime";
const ROLES =
  /(?<![\w.$])(anon|authenticated|service_role|authenticator|dashboard_user|supabase_[a-z0-9_]+)(?![\w$])/gi;
// `net` only before `http_*` (pg_net), so a table alias `net` is not flagged. Quotes are optional.
const QUALIFIED = new RegExp(
  `(?<![\\w.$])"?(${SCHEMAS.join("|")}|net(?="?\\s*\\.\\s*"?http_))"?\\s*\\.\\s*"?([a-z_][a-z0-9_]*)`,
  "gi",
);
// A setting Storage makes for each request, and the operation names it can hold: text, not tables.
const SETTING = /\bcurrent_setting\s*\(\s*'(storage\.[a-z_]+)'/gi;
const OPERATION = /'storage\.object\.[a-z0-9_]+'/gi;
/** Migration file names, the same rule in exit-plan.sh: a version, `_`, a name. */
export const MIGRATION_FILE = /^\d+_.+\.sql$/;
const EXTENSION = /\bcreate\s+extension\s+(?:if\s+not\s+exists\s+)?"?([a-z_][a-z0-9_]*)/gi;

/**
 * SQL without `--` and `/* *\/` comments. Quoted text is kept whole, so `'--'` stays. A
 * dollar-quoted body (`$$ ... $$`, `$tag$ ... $tag$`) is code: its own comments go too.
 */
export function stripComments(sql) {
  return sql.replace(
    /'(?:[^']|'')*'|\$([a-z_][a-z0-9_]*)?\$([\s\S]*?)\$\1\$|--[^\n]*|\/\*[\s\S]*?\*\//gi,
    (part, tag = "", body = "") => {
      if (part.startsWith("'")) return part;
      if (part.startsWith("$")) return `$${tag}$${stripComments(body)}$${tag}$`;
      return " ";
    },
  );
}

/** Supabase-only names a piece of SQL uses, each once, in order of first use. */
export function scan(sql) {
  const code = stripComments(sql);
  const names = new Set();
  for (const m of code.matchAll(EXTENSION)) names.add(`extension ${m[1].toLowerCase()}`);
  for (const m of code.matchAll(SETTING)) names.add(`setting ${m[1].toLowerCase()}`);
  const objects = code.replace(SETTING, " ").replace(OPERATION, " ");
  for (const m of objects.matchAll(QUALIFIED)) names.add(`${m[1]}.${m[2]}`.toLowerCase());
  for (const m of code.matchAll(ROLES)) {
    const name = m[1].toLowerCase();
    if (name === PUBLICATION) names.add(`publication ${PUBLICATION}`);
    else if (!SCHEMAS.includes(name)) names.add(name);
  }
  return names;
}

/** Names the stub makes (create role, table, function ...), so plain Postgres has them. */
export function madeBy(stub) {
  const code = stripComments(stub);
  const made = new Set();
  const create =
    /\bcreate\s+(?:or\s+replace\s+)?(?:role|user|function|procedure|table|view|sequence|type)\s+(?:if\s+not\s+exists\s+)?"?([a-z_][a-z0-9_]*(?:\.[a-z_][a-z0-9_]*)?)/gi;
  for (const m of code.matchAll(create)) made.add(m[1].toLowerCase());
  return made;
}

/** Lines of the "Leaving Supabase (exit plan)" section of infra/README.md. */
function checklist(readme) {
  const start = readme.indexOf("## Leaving Supabase (exit plan)");
  if (start < 0) return [];
  const rest = readme.slice(start + 1);
  const next = rest.search(/\n## /);
  return (next < 0 ? rest : rest.slice(0, next)).split("\n").filter((l) => /^\s*- /.test(l));
}

// Not made by the stub: migrations make the first two; an unset setting reads as null.
const NOT_IN_STUB = /^(extension|publication|setting) /;

/** Each Supabase-only name the migrations use, with the first file (by version) that uses it. */
function firstUses(migrations) {
  const first = new Map();
  const files = [...migrations].sort((a, b) => a.file.localeCompare(b.file));
  for (const { file, sql } of files) {
    for (const name of scan(sql)) if (!first.has(name)) first.set(name, file);
  }
  return first;
}

/** Every problem as { part, text }; part is "" for a name on no part. */
function problems({ migrations, list, stub, readme }) {
  const partOf = new Map(
    Object.entries(list).flatMap(([part, names]) => names.map((name) => [name, part])),
  );
  const used = firstUses(migrations);
  const made = madeBy(stub);
  const items = checklist(readme);
  const found = [];
  for (const [name, file] of used) {
    if (partOf.has(name)) continue;
    found.push({
      part: "",
      text: `${name} is Supabase-only and not in scripts/db/supabase-only.json (first in ${file})`,
    });
  }
  for (const [name, part] of partOf) {
    if (!used.has(name)) {
      found.push({
        part,
        text: `${name} (${part}) is in supabase-only.json but no migration uses it`,
      });
    }
    if (!NOT_IN_STUB.test(name) && !made.has(name)) {
      found.push({ part, text: `${name} (${part}) is not made by scripts/db/supabase-stub.sql` });
    }
  }
  for (const part of Object.keys(list)) {
    const line = new RegExp(`^\\s*- \\W*${part}\\b`);
    if (items.some((item) => line.test(item))) continue;
    found.push({ part, text: `part ${part} has no line in infra/README.md "Leaving Supabase"` });
  }
  return found;
}

/** Runs every check. Returns the exit code: 0 when all pass. */
export async function runCheck({ migrations, list, stub, readme, log }) {
  const found = problems({ migrations, list, stub, readme });
  for (const { text } of found) log(`::error::${text}`);
  const failed = new Set(found.map(({ part }) => part));
  for (const part of Object.keys(list)) if (!failed.has(part)) log(`ok ${part}`);
  return found.length > 0 ? 1 : 0;
}

const isMain = import.meta.url === pathToFileURL(process.argv[1] ?? "").href;
if (isMain) {
  const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
  const dir = new URL("../supabase/migrations/", import.meta.url);
  const migrations = readdirSync(dir)
    .filter((name) => MIGRATION_FILE.test(name))
    .map((file) => ({ file, sql: readFileSync(new URL(file, dir), "utf8") }));
  const code = await runCheck({
    migrations,
    list: JSON.parse(read("./db/supabase-only.json")),
    stub: read("./db/supabase-stub.sql"),
    readme: read("../infra/README.md"),
    log: (line) => process.stdout.write(`${line}\n`),
  });
  process.exit(code);
}

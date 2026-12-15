// Supabase keys applied migrations by the 14-digit version, so two files with the same
// version break `supabase db push`. Two lanes did this once (20261215103000).
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { test } from "node:test";

const files = readdirSync(new URL("../supabase/migrations/", import.meta.url)).filter((f) =>
  f.endsWith(".sql"),
);

test("every migration file starts with a 14-digit version and a name", () => {
  const bad = files.filter((f) => !/^\d{14}_[a-z0-9_]+\.sql$/.test(f));
  assert.deepEqual(bad, []);
});

test("no two migration files share a version", () => {
  const seen = new Map();
  const twice = [];
  for (const f of files) {
    const version = f.slice(0, 14);
    if (seen.has(version)) twice.push(`${seen.get(version)} and ${f}`);
    else seen.set(version, f);
  }
  assert.deepEqual(twice, []);
});

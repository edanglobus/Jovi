import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { permissionKeys } from "@jovi/shared";
import { describe, expect, it } from "vitest";

const migrations = join(import.meta.dirname, "../../../../../supabase/migrations");

/** Every key the migrations add to identity.permissions, the catalog roles pick from. */
function catalogKeys() {
  const keys: string[] = [];
  for (const file of readdirSync(migrations).filter((name) => name.endsWith(".sql"))) {
    const sql = readFileSync(join(migrations, file), "utf8");
    for (const block of sql.matchAll(/insert into identity\.permissions[^;]*;/g)) {
      for (const row of block[0].matchAll(/\(\s*'([a-z_]+\.[a-z_]+)'/g))
        keys.push(row[1] as string);
    }
  }
  return keys.sort();
}

describe("permission keys", () => {
  it("Given the shared permission keys, when compared with the DB catalog, then they are the same list", () => {
    expect(catalogKeys().length).toBeGreaterThan(0);
    expect([...permissionKeys].sort()).toEqual(catalogKeys());
  });
});

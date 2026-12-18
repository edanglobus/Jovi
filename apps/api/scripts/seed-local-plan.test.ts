import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkLocalSupabase, checkLocalTarget, demo, demoPerson } from "./seed-local-plan";

const local = {
  supabaseUrl: "http://127.0.0.1:54321",
  databaseUrl: "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
  key: "sb_publishable_local",
};

describe("local seed guard", () => {
  it("Given local Supabase and database urls and a key, then the seed may run", () => {
    expect(checkLocalTarget(local)).toBeNull();
  });

  it.each([
    ["a hosted Supabase url", { ...local, supabaseUrl: "https://abc.supabase.co" }, "SUPABASE_URL"],
    [
      "a hosted database url",
      {
        ...local,
        databaseUrl: "postgresql://u:p@aws-0-eu-west-1.pooler.supabase.com:5432/postgres",
      },
      "DATABASE_URL",
    ],
    [
      "a local database url whose query names another host",
      { ...local, databaseUrl: "postgresql://u:p@127.0.0.1:5432/postgres?host=db.abc.supabase.co" },
      "DATABASE_URL",
    ],
    ["an empty database url", { ...local, databaseUrl: "" }, "DATABASE_URL"],
    ["no key", { ...local, key: undefined }, "PUBLISHABLE_KEY"],
  ])("Given %s, then the seed refuses to run", (_name, target, names) => {
    expect(checkLocalTarget(target)).toContain(names);
  });
});

describe("demo people", () => {
  it("Given the local Supabase config, then both demo phones log in with the demo code", () => {
    const config = readFileSync(new URL("../../../supabase/config.jsonc", import.meta.url), "utf8");
    for (const person of [demo.owner, demo.tech]) {
      expect(config).toContain(`"${person.phone.slice(1)}": "${demo.code}"`);
    }
  });
});

describe("local token", () => {
  it("Given a local Supabase url and a key, then a demo token may be made", () => {
    expect(checkLocalSupabase(local)).toBeNull();
  });

  it("Given a hosted Supabase url, then no demo token is made", () => {
    expect(checkLocalSupabase({ ...local, supabaseUrl: "https://abc.supabase.co" })).toContain(
      "SUPABASE_URL",
    );
  });

  it.each([
    [undefined, "owner"],
    ["owner", "owner"],
    ["tech", "tech"],
    ["admin", null],
  ])("Given %s on the command line, then the demo person is %s", (arg, person) => {
    expect(demoPerson(arg)).toBe(person);
  });
});

// The search SQL repeats two numbers from @jovi/shared (SQL cannot import them). This test fails
// when one side changes and the other does not. Spec: agent-os/specs/2026-12-14-2130-search-filters
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PHONE_SEARCH_MIN_DIGITS, TECH_CONTACT_HOURS } from "@jovi/shared";
import { describe, expect, it } from "vitest";

/** The newest migration that (re)creates jobs.matching_jobs: the one the database runs. */
function matchingJobsSql(): string {
  const root = fileURLToPath(new URL("../../../../../../../supabase/migrations", import.meta.url));
  const sources = readdirSync(root)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => readFileSync(`${root}/${name}`, "utf8"))
    .filter((source) => /create (or replace )?function jobs\.matching_jobs\(/.test(source));
  const newest = sources.at(-1);
  if (newest === undefined) throw new Error("no migration creates jobs.matching_jobs");
  return newest;
}

describe("jobs.matching_jobs keeps in sync with @jovi/shared", () => {
  it("given TECH_CONTACT_HOURS, when the SQL is read, then its contact window uses the same hours", () => {
    expect(matchingJobsSql()).toContain(`interval '${TECH_CONTACT_HOURS} hours'`);
  });

  it("given PHONE_SEARCH_MIN_DIGITS, when the SQL is read, then phone matching starts at the same digits", () => {
    expect(matchingJobsSql()).toContain(`length(digits) < ${PHONE_SEARCH_MIN_DIGITS}`);
  });
});

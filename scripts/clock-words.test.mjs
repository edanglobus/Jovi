// An app that words a time itself keeps AM/PM after a person picked 24-hour (B1040): five places did.
// Spec: agent-os/specs/2027-01-02-1000-clock-choice
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";

const root = resolve(import.meta.dirname, "..");
const OWN_CLOCK =
  /\b(?:timeStyle|hour12|hourCycle):|\bhour: "(?:numeric|2-digit)"|\btoLocaleTimeString\(/;

test("Given the code of the web and the phone, then no file words a clock itself: times come from formatTime, formatDate or hourText of @jovi/shared", () => {
  const files = execFileSync("git", ["ls-files", "apps/web/src", "apps/mobile/src"], {
    cwd: root,
    encoding: "utf8",
  })
    .split("\n")
    .filter((file) => /\.tsx?$/.test(file) && !/\.(?:test|fake)\.tsx?$/.test(file));

  const own = files.filter((file) => OWN_CLOCK.test(readFileSync(join(root, file), "utf8")));

  assert.ok(files.length > 500);
  assert.deepEqual(own, []);
});

test("Given the API, then it never picks a clock: one person's choice would change every customer's email", () => {
  const found = spawnSync("git", ["grep", "-l", "createClockStore", "--", "apps/api"], {
    cwd: root,
    encoding: "utf8",
  });

  // 1: git grep found nothing.
  assert.equal(found.status, 1, found.stdout);
});

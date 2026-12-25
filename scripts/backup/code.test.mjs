// Spec: agent-os/specs/2026-12-22-1935-off-site-backups
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { backupCode } from "./code.mjs";

const work = mkdtempSync(join(tmpdir(), "jovi-code-test-"));
after(() => rmSync(work, { recursive: true, force: true }));
// A git hook sets GIT_DIR for this repo; these repos, and the copy under test, are their own.
for (const key of Object.keys(process.env)) if (key.startsWith("GIT_")) delete process.env[key];
const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" });

describe("weekly code copy", () => {
  it("Given a repository, when the weekly copy runs, then a bundle with every branch and tag is stored and can be cloned", async () => {
    const source = join(work, "source");
    git(work, "init", "-q", "-b", "main", source);
    const who = ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "core.hooksPath="];
    git(source, ...who, "commit", "-q", "--allow-empty", "-m", "one");
    git(source, "tag", "v1");
    git(source, "branch", "develop");
    const saved = join(work, "saved.bundle");
    const names = [];

    await backupCode({
      repository: source,
      now: new Date("2026-12-20T05:52:00Z"),
      bucket: { put: async (name, path) => names.push(name) && copyFileSync(path, saved) },
      log: () => undefined,
    });
    git(work, "clone", "-q", "--bare", saved, "copy.git");

    assert.deepEqual(names, ["code/20261220T055200Z.bundle"]);
    const refs = git(join(work, "copy.git"), "for-each-ref", "--format=%(refname)");
    for (const ref of ["refs/heads/main", "refs/heads/develop", "refs/tags/v1"]) {
      assert.ok(refs.includes(ref), ref);
    }
  });

  it("Given the repository can't be read, when it runs, then nothing is stored and it fails", async () => {
    let stored = 0;
    const run = backupCode({
      repository: join(work, "nowhere"),
      bucket: { put: async () => stored++ },
      log: () => undefined,
    });

    await assert.rejects(run, /^Error: git clone failed$/);
    assert.equal(stored, 0);
  });
});

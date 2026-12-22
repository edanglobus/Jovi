// Weekly copy of the code: one git bundle with every branch and tag. `git clone <file>` opens it.
// Reads the repository without a login, which works while it is public; once private this fails
// loudly and needs a read-only token.
// Spec: agent-os/specs/2026-12-22-1935-off-site-backups
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createBucket } from "./gcs.mjs";
import { codeName } from "./names.mjs";

function git(step, args) {
  const result = spawnSync("git", args, {
    // Never ask for a password: there is no one to type it.
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
    stdio: "ignore",
  });
  if (result.status !== 0) throw new Error(`git ${step} failed`);
}

export async function backupCode({ repository, bucket, now = new Date(), log }) {
  const work = mkdtempSync(join(tmpdir(), "jovi-code-"));
  try {
    const copy = join(work, "repo.git");
    const bundle = join(work, "code.bundle");
    git("clone", ["clone", "--quiet", "--bare", repository, copy]);
    git("bundle", ["-C", copy, "bundle", "create", bundle, "--all"]);
    git("verify", ["-C", copy, "bundle", "verify", bundle]);
    const name = codeName(now);
    await bucket.put(name, bundle);
    log(`backup: stored ${name} (${Math.ceil(statSync(bundle).size / 1024)} kB)`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const log = (line) => process.stdout.write(`${line}\n`);
  try {
    const repository = process.env.CODE_REPOSITORY;
    if (!repository) throw new Error("set CODE_REPOSITORY");
    await backupCode({ repository, bucket: createBucket(), log });
  } catch (error) {
    log(`::error::backup code: ${error.message}`);
    process.exit(1);
  }
}

// The backup image's tag is the hash of the files it is made of, so `backup.image` in
// envs/<env>.tfvars says exactly which code runs. `node scripts/backup/image.mjs` prints the tag;
// with `--write` it also puts it in every env that has a backup image.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../../", import.meta.url);
const envs = new URL("infra/terraform/envs/", root);

// Must be every file the Dockerfile copies (release.test.mjs checks).
export const SOURCES = [
  "scripts/backup/Dockerfile",
  "scripts/backup/code.mjs",
  "scripts/backup/db.mjs",
  "scripts/backup/download.mjs",
  "scripts/backup/each.mjs",
  "scripts/backup/entrypoint.sh",
  "scripts/backup/files.mjs",
  "scripts/backup/gcs.mjs",
  "scripts/backup/login.mjs",
  "scripts/backup/marks.mjs",
  "scripts/backup/names.mjs",
  "scripts/db-smoke.mjs",
  "scripts/db/supabase-stub.sql",
  "scripts/restore-check.mjs",
  "scripts/restore/dump.sh",
  "scripts/restore/erased.sh",
  "scripts/restore/restore.sh",
];

export function imageTag() {
  const hash = createHash("sha256");
  for (const path of SOURCES) hash.update(`${path}\0`).update(readFileSync(new URL(path, root)));
  return `src-${hash.digest("hex").slice(0, 16)}`;
}

/** Each env's tfvars file with the tag of its backup image; envs without one are left out. */
export function envImages() {
  return readdirSync(envs)
    .filter((name) => name.endsWith(".tfvars"))
    .map((name) => {
      const text = readFileSync(new URL(name, envs), "utf8");
      return { name, text, tag: text.match(/\/jovi-backup:([\w-]+)"/)?.[1] };
    })
    .filter(({ tag }) => tag);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const tag = imageTag();
  if (process.argv[2] === "--write") {
    for (const { name, text, tag: old } of envImages()) {
      writeFileSync(
        new URL(name, envs),
        text.replace(`jovi-backup:${old}"`, `jovi-backup:${tag}"`),
      );
    }
  }
  process.stdout.write(`${tag}\n`);
}

// Downloads and opens the newest database backup: `node scripts/backup/fetch.mjs <out dir>`.
// Fails when the newest one is older than a day: then the backups stopped. Needs an identity that
// may read the bucket (GCS_ACCESS_TOKEN in GitHub). Personal data: delete the folder after use.
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { createBucket } from "./gcs.mjs";
import { FULL_KINDS, newestFull } from "./names.mjs";

const MAX_HOURS = 26;

try {
  const out = process.argv[2];
  if (!out) throw new Error("usage: fetch.mjs <out dir>");
  const bucket = createBucket();
  const names = (await Promise.all(FULL_KINDS.map((kind) => bucket.list(`${kind}/`)))).flat();
  const name = newestFull(names, new Date(), MAX_HOURS);
  mkdirSync(out, { recursive: true, mode: 0o700 });
  const archive = `${out}/backup.tar.gz`;
  await bucket.get(name, archive);
  const opened = spawnSync("tar", ["-xzf", archive, "-C", out], { stdio: "ignore" });
  rmSync(archive);
  if (opened.status !== 0) throw new Error("the archive does not open");
  process.stdout.write(`backup: opened ${name}\n`);
} catch (error) {
  process.stdout.write(`::error::${error.message}\n`);
  process.exit(1);
}

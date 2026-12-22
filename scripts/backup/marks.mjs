// Marks the photo copies whose file is gone, from the list the files job left (files.mjs). The bucket
// deletes a copy some days after its mark. A job of its own with no key and no password: a mark may
// be set in the past, so who can mark can make the bucket delete. The list never holds a time.
// Spec: agent-os/specs/2026-12-22-1230-backup-costs
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { forEach } from "./each.mjs";
import { createBucket } from "./gcs.mjs";
import { newestMarks } from "./names.mjs";

const MAX_HOURS = 20;

export async function markCopies({ bucket, now = new Date(), log }) {
  // An old list must not count again: that would keep a deleted person's photos longer.
  const list = newestMarks(await bucket.list("marks/"), now, MAX_HOURS);
  const path = join(mkdtempSync(join(tmpdir(), "marks-")), "list.json");
  await bucket.get(list, path);
  const names = JSON.parse(readFileSync(path, "utf8"));
  const failed = await forEach(names, (name) => bucket.mark(name, now));
  log(`marks: ${names.length - failed.length} marked, ${failed.length} failed`);
  if (failed.length) throw new Error(`${failed.length} copies were not marked`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const log = (line) => process.stdout.write(`${line}\n`);
  try {
    await markCopies({ bucket: createBucket(), log });
  } catch (error) {
    log(`::error::backup marks: ${error.message}`);
    process.exit(1);
  }
}

// Nightly copy of Supabase Storage (job photos, receipts, logos) into the backup bucket: one copy of
// each version of a file. When the file is gone its copy gets a mark, and the bucket deletes it 80
// days after the mark (B231). Paths hold ids; logs hold counts only.
// Spec: agent-os/specs/2026-12-22-1935-off-site-backups, agent-os/specs/2026-12-22-1230-backup-costs
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { createBucket } from "./gcs.mjs";

const AT_ONCE = 4;
// An empty list with this many unmarked copies is a fault, not a clean-up.
const SUSPICIOUS = 100;
// Made to expire within days, so no copy.
const LIST = `
select coalesce(json_agg(json_build_object('bucket', bucket_id, 'path', name,
         'changed', floor(extract(epoch from coalesce(updated_at, created_at)) * 1000)::bigint,
         'type', metadata ->> 'mimetype') order by bucket_id, name), '[]')
  from storage.objects
 where bucket_id not in ('exports', 'imports') and name not like '%/.emptyFolderPlaceholder'`;

/** Reads the file list from the database the PG* env vars point at, in a read-only transaction. */
async function listFiles() {
  try {
    const { stdout } = await promisify(execFile)(
      "psql",
      ["-qAtX", "-v", "ON_ERROR_STOP=1", "-c", "begin read only", "-c", LIST, "-c", "commit"],
      {
        maxBuffer: 512 * 1024 * 1024,
      },
    );
    return JSON.parse(stdout);
  } catch {
    // psql's text may name the host or user.
    throw new Error("could not read the file list");
  }
}

/** Reads one file from Storage; undefined when it can't. */
function storageReader({ url, secretKey }) {
  return async ({ bucket, path }) => {
    const encoded = [bucket, ...path.split("/")].map(encodeURIComponent).join("/");
    const response = await fetch(`${url}/storage/v1/object/${encoded}`, {
      headers: { apikey: secretKey },
      signal: AbortSignal.timeout(120_000),
    }).catch(() => undefined);
    return response?.ok ? Buffer.from(await response.arrayBuffer()) : undefined;
  };
}

const PREFIX = "files/";
const nameOf = (file) => `${PREFIX}${file.bucket}/${file.path}@${file.changed}`;

/** Runs `work` on each item, a few at once. Answers the items that failed. */
async function forEach(items, work) {
  const failed = [];
  const queue = [...items];
  const worker = async () => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      await work(item).catch(() => failed.push(item));
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  return failed;
}

/** Copies what has no copy yet and marks copies whose file is gone. Throws at the end if some failed. */
export async function copyFiles({ list, read, bucket, now = new Date(), log }) {
  const files = await list();
  const copies = await bucket.entries(PREFIX);
  const have = new Set(copies.map(({ name }) => name));
  const missing = files.filter((file) => !have.has(nameOf(file)));
  const failed = await forEach(missing, async (file) => {
    const body = await read(file);
    if (!body) throw new Error("not readable");
    await bucket.put(nameOf(file), body, {
      contentType: file.type ?? undefined,
      storageClass: "COLDLINE",
    });
  });
  // Deleted or replaced while we copied is fine: a replaced one is copied tomorrow.
  const live = failed.length ? new Set((await list()).map(nameOf)) : null;
  const lost = failed.filter((file) => live?.has(nameOf(file))).length;

  const names = new Set(files.map(nameOf));
  const gone = copies.filter(({ name, customTime }) => !names.has(name) && !customTime);
  if (!files.length && gone.length >= SUSPICIOUS) {
    throw new Error(`the file list is empty but ${gone.length} copies exist`);
  }
  // A mark can't be taken off, so a file that is there again gets a later one each night.
  const back = copies.filter(({ name, customTime }) => names.has(name) && customTime);
  const unmarked = await forEach([...gone, ...back], ({ name }) => bucket.mark(name, now));

  log(
    `files: ${files.length} in Storage, ${missing.length - failed.length} copied, ${files.length - missing.length} already there, ${failed.length - lost} gone meanwhile, ${lost} failed; ${gone.length} marked as gone, ${back.length} back, ${unmarked.length} not marked`,
  );
  const problems = [
    lost && `${lost} files were not copied`,
    unmarked.length && `${unmarked.length} copies were not marked`,
  ].filter(Boolean);
  if (problems.length) throw new Error(problems.join(", "));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const log = (line) => process.stdout.write(`${line}\n`);
  try {
    const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: secretKey } = process.env;
    if (!url || !secretKey) throw new Error("set SUPABASE_URL and SUPABASE_SECRET_KEY");
    await copyFiles({
      list: listFiles,
      read: storageReader({ url, secretKey }),
      bucket: createBucket(),
      log,
    });
  } catch (error) {
    log(`::error::backup files: ${error.message}`);
    process.exit(1);
  }
}

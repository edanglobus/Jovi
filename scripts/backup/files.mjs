// Nightly copy of Supabase Storage (job photos, receipts, logos) into this month's folder of the
// backup bucket. Each month starts a new full set, so a live file always has a copy and a deleted
// one ages out with its folder (B231). Paths hold ids; logs hold counts only.
// Spec: agent-os/specs/2026-12-22-1935-off-site-backups
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { createBucket } from "./gcs.mjs";
import { monthOf } from "./names.mjs";

const AT_ONCE = 4;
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

export const fileName = (at, file) =>
  `files/${monthOf(at)}/${file.bucket}/${file.path}@${file.changed}`;

/** Copies what this month's folder doesn't have yet. Throws at the end when some failed. */
export async function copyFiles({ list, read, bucket, now = new Date(), log }) {
  const files = await list();
  const have = new Set(await bucket.list(`files/${monthOf(now)}/`));
  const missing = files.filter((file) => !have.has(fileName(now, file)));
  const failed = [];
  const queue = [...missing];
  let copied = 0;
  const worker = async () => {
    for (let file = queue.shift(); file; file = queue.shift()) {
      try {
        const body = await read(file);
        if (!body) throw new Error("not readable");
        await bucket.put(fileName(now, file), body, file.type ?? undefined);
        copied += 1;
      } catch {
        failed.push(file);
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));

  // Deleted or replaced while we copied is fine: a replaced one is copied tomorrow.
  const live = failed.length ? new Set((await list()).map((file) => fileName(now, file))) : null;
  const lost = failed.filter((file) => live?.has(fileName(now, file))).length;
  log(
    `files: ${files.length} in Storage, ${copied} copied, ${files.length - missing.length} already there, ${failed.length - lost} gone meanwhile, ${lost} failed`,
  );
  if (lost) throw new Error(`${lost} files were not copied`);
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

// Nightly copy of Supabase Storage (job photos, receipts, logos) into the backup bucket: one copy of
// each version of a file. It also leaves a list of copies whose file is gone: marks.mjs marks those,
// and the bucket deletes a copy some days after its mark (B231). Paths hold ids; logs hold counts only.
// Spec: agent-os/specs/2026-12-22-1935-off-site-backups, agent-os/specs/2026-12-22-1230-backup-costs,
// agent-os/specs/2026-12-23-0006-backup-files-read-only
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { forEach } from "./each.mjs";
import { createBucket } from "./gcs.mjs";
import { marksName } from "./names.mjs";

// This many gone in one night and at least half of all, or simply all: more likely a fault than a
// clean-up.
const MANY = 20;
// Made to expire within days, so no copy.
const LIST = `
select coalesce(json_agg(json_build_object('bucket', bucket_id, 'path', name,
         'changed', floor(extract(epoch from coalesce(updated_at, created_at)) * 1000)::bigint,
         'type', metadata ->> 'mimetype') order by bucket_id, name), '[]')
  from storage.objects
 where bucket_id not in ('exports', 'imports') and name not like '%/.emptyFolderPlaceholder'`;

/**
 * Reads the file list from the database the PG* env vars point at, in a read-only transaction.
 * With row_security off, a login that may not see every row gets an error, not an empty list.
 */
export async function listFiles(env = process.env) {
  try {
    const { stdout } = await promisify(execFile)(
      "psql",
      [
        "-qAtX",
        ...["-v", "ON_ERROR_STOP=1"],
        ...["-c", "begin read only", "-c", "set local row_security = off"],
        ...["-c", LIST, "-c", "commit"],
      ],
      { env, maxBuffer: 512 * 1024 * 1024 },
    );
    return JSON.parse(stdout);
  } catch {
    // psql's text may name the host or user.
    throw new Error("could not read the file list");
  }
}

/** `<bucket>/<path>` as Storage wants it in a url. */
export const urlPath = ({ bucket, path }) =>
  [bucket, ...path.split("/")].map(encodeURIComponent).join("/");

/** Our own read-only key; the publishable key only gets the request to Storage (B419). */
export const backupKeyHeaders = (publishableKey, backupKey) => ({
  apikey: publishableKey,
  "x-backup-key": backupKey,
});

/** The headers that open Storage: the read-only key or the secret key, never both. */
function storageHeaders(env) {
  const { BACKUP_STORAGE_KEY, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY } = env;
  if (BACKUP_STORAGE_KEY && SUPABASE_PUBLISHABLE_KEY && !SUPABASE_SECRET_KEY) {
    return backupKeyHeaders(SUPABASE_PUBLISHABLE_KEY, BACKUP_STORAGE_KEY);
  }
  if (SUPABASE_SECRET_KEY && !BACKUP_STORAGE_KEY) return { apikey: SUPABASE_SECRET_KEY };
  throw new Error(
    "set BACKUP_STORAGE_KEY and SUPABASE_PUBLISHABLE_KEY, or only SUPABASE_SECRET_KEY",
  );
}

/** Reads one file from Storage; undefined when it can't. */
function storageReader({ url, headers }) {
  return async (file) => {
    // A new url each time: a cache that ignores our key header can't give this answer to someone else.
    const response = await fetch(
      `${url}/storage/v1/object/${urlPath(file)}?nonce=${randomUUID()}`,
      {
        headers,
        signal: AbortSignal.timeout(120_000),
      },
    ).catch(() => undefined);
    return response?.ok ? Buffer.from(await response.arrayBuffer()) : undefined;
  };
}

const PREFIX = "files/";
const nameOf = (file) => `${PREFIX}${file.bucket}/${file.path}@${file.changed}`;

/** Copies what has no copy yet and lists the copies to mark. Throws at the end if some failed. */
export async function copyFiles({ list, read, bucket, manyGone = false, now = new Date(), log }) {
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
  // A mark can't be taken off, so a file that is there again gets a later one each night.
  const back = copies.filter(({ name, customTime }) => names.has(name) && customTime);
  const unmarked = copies.filter(({ customTime }) => !customTime).length;
  const many = gone.length >= MANY && gone.length * 2 >= unmarked;
  const suspicious = !manyGone && gone.length > 0 && (many || !files.length);
  // Always a list, also an empty one: the marks job must never use yesterday's.
  if (!suspicious) {
    const toMark = [...gone, ...back].map(({ name }) => name);
    await bucket.put(marksName(now), Buffer.from(JSON.stringify(toMark)));
  }

  log(
    `files: ${files.length} in Storage, ${missing.length - failed.length} copied, ${files.length - missing.length} already there, ${failed.length - lost} gone meanwhile, ${lost} failed; ${gone.length} copies without a file, ${back.length} back`,
  );
  if (suspicious) throw new Error(`${gone.length} of ${unmarked} files are gone, none marked`);
  if (lost) throw new Error(`${lost} files were not copied`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const log = (line) => process.stdout.write(`${line}\n`);
  try {
    const { SUPABASE_URL: url } = process.env;
    if (!url) throw new Error("set SUPABASE_URL");
    const headers = storageHeaders(process.env);
    await copyFiles({
      list: listFiles,
      read: storageReader({ url, headers }),
      bucket: createBucket(),
      // Set by hand after a look, when so many files are really gone (infra/README.md).
      manyGone: process.env.MANY_GONE_OK === "yes",
      log,
    });
  } catch (error) {
    log(`::error::backup files: ${error.message}`);
    process.exit(1);
  }
}

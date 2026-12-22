// The few Google Cloud Storage calls the backups need, on fetch. The backup jobs may create
// objects and list names; the marks job may only date photo copies (infra/terraform/modules/backup). An error names the step and status,
// never a token or an answer.
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, openAsBlob } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const METADATA_TOKEN =
  "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token";
const TRIES = 3;
const CALL_MS = 20 * 60 * 1000;

/** In Cloud Run the token comes from the job's own identity; in GitHub from the login step. */
async function defaultToken() {
  if (process.env.GCS_ACCESS_TOKEN) return process.env.GCS_ACCESS_TOKEN;
  const response = await fetch(METADATA_TOKEN, { headers: { "Metadata-Flavor": "Google" } });
  if (!response.ok) throw new Error(`storage token: status ${response.status}`);
  return (await response.json()).access_token;
}

export async function md5Of(file) {
  const hash = createHash("md5");
  await pipeline(createReadStream(file), hash);
  return hash.digest("base64");
}

/** A bucket: `put` creates and checks, `list` gives names, `mark` dates one, `get` downloads. */
export function createBucket({
  bucket = process.env.BACKUP_BUCKET,
  endpoint = process.env.GCS_ENDPOINT || "https://storage.googleapis.com",
  token = defaultToken,
  waitMs = 2000,
} = {}) {
  if (!bucket) throw new Error("BACKUP_BUCKET is not set");
  const objects = `/storage/v1/b/${encodeURIComponent(bucket)}/o`;

  /** One try: the answer, or the status that says why not (0: no answer at all). */
  async function once(path, init) {
    const headers = { ...init.headers, authorization: `Bearer ${await token()}` };
    const signal = AbortSignal.timeout(CALL_MS);
    const response = await fetch(`${endpoint}${path}`, { ...init, headers, signal }).catch(
      () => undefined,
    );
    return response?.ok ? { response } : { status: response?.status ?? 0 };
  }

  /** One call; a busy or broken answer (429, 5xx, none) is tried again. 412: the name exists. */
  async function call(step, path, init = {}) {
    for (let attempt = 1; ; attempt++) {
      const { response, status } = await once(path, init);
      if (response || status === 412) return { response, attempt };
      const again = status === 0 || status === 429 || status >= 500;
      if (!again || attempt === TRIES) throw new Error(`storage ${step}: status ${status}`);
      await new Promise((done) => setTimeout(done, waitMs * attempt));
    }
  }

  async function* pages(prefix) {
    let pageToken = "";
    do {
      const query = new URLSearchParams({
        prefix,
        fields: "items(name,md5Hash,customTime),nextPageToken",
        ...(pageToken && { pageToken }),
      });
      const { response } = await call("list", `${objects}?${query}`);
      const page = await response.json();
      yield page.items ?? [];
      pageToken = page.nextPageToken ?? "";
    } while (pageToken);
  }

  return {
    /** Stores a file path or a Buffer under a new name. Never overwrites. */
    async put(name, source, { contentType = "application/octet-stream", storageClass } = {}) {
      const isPath = typeof source === "string";
      const body = isPath ? await openAsBlob(source) : source;
      const md5 = isPath ? await md5Of(source) : createHash("md5").update(source).digest("base64");
      // ifGenerationMatch=0: only when no object has this name.
      const query = new URLSearchParams({
        uploadType: "media",
        ifGenerationMatch: "0",
        name,
        ...(storageClass && { storageClass }),
      });
      const { response, attempt } = await call("put", `/upload${objects}?${query}`, {
        method: "POST",
        headers: { "content-type": contentType },
        body,
      });
      let stored;
      if (response) stored = await response.json();
      // A try whose answer got lost may have stored it: then the name is there with our MD5.
      else if (attempt > 1) {
        for await (const items of pages(name)) stored ??= items.find((item) => item.name === name);
      } else throw new Error("storage put: the name is taken");
      if (stored?.md5Hash !== md5) throw new Error("storage put: what was stored differs");
    },

    /** Every object name that starts with `prefix`. */
    async list(prefix) {
      const names = [];
      for await (const items of pages(prefix)) names.push(...items.map((item) => item.name));
      return names;
    },

    /** Every object under `prefix` with its mark, if it has one. */
    async entries(prefix) {
      const found = [];
      for await (const items of pages(prefix)) {
        found.push(...items.map(({ name, customTime }) => ({ name, customTime })));
      }
      return found;
    },

    /** Sets an object's custom time. Google lets it move later, never earlier or away. */
    async mark(name, at) {
      await call("mark", `${objects}/${encodeURIComponent(name)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ customTime: at.toISOString() }),
      });
    },

    /** Downloads an object to a file. */
    async get(name, path) {
      const { response } = await call("get", `${objects}/${encodeURIComponent(name)}?alt=media`);
      await pipeline(Readable.fromWeb(response.body), createWriteStream(path, { mode: 0o600 }));
    },
  };
}

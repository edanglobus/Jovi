// Supabase Storage adapter of the storage port (B170). Signs with the caller's own access token
// and the publishable key, so Storage RLS checks each link live; no secret key here. The remover
// (nightly cleanup only, B174), the logo reader (`logos` only, B318) and the writer (queue
// handlers only, buckets `exports` B173 and `invoices` B410) are separate adapters with the secret
// key. Tokens, keys, paths and signed urls never go in a log or error: only the step and status do.
import { isAlreadyStored } from "@jovi/shared";
import { z } from "zod";
import {
  type FileStorage,
  LOGO_MAX_BYTES,
  type LogoReader,
  type SignedLink,
  StorageRefused,
  type StorageRemover,
  StorageUnavailable,
  type StorageWriter,
  UPLOAD_LINK_SECONDS,
} from "./port";

export interface SupabaseFileStorageDeps {
  url: string;
  publishableKey: string;
  fetch: typeof globalThis.fetch;
}

/** The remover's and the writer's deps: both use the secret key. */
export interface SupabaseSecretKeyDeps {
  url: string;
  /** sb_secret_ key; anything else: `remove` and `put` answer unavailable. */
  secretKey?: string | undefined;
  fetch: typeof globalThis.fetch;
}

/** For the links a person waits on; the queue handlers pass their own signal. */
const timeoutMs = 10_000;
const uploadBody = z.object({ url: z.string().min(1) });
const readBody = z.object({ signedURL: z.string().min(1) });
const UPLOAD_STEP = "sign_upload";
const LOGO_STEP = "logo_read";
const REFUSED = new Set([400, 401, 403, 404]);

/** Like "already there", hosted Storage sends "no such file" as a 400 with the 404 in the body. */
const goneBody = z.object({
  statusCode: z.union([z.literal("404"), z.literal(404)]),
  error: z.literal("not_found"),
});

/** Each path part is encoded; the slashes between them stay. */
const objectPath = (bucket: string, path: string) =>
  [bucket, ...path.split("/")].map(encodeURIComponent).join("/");

/** The answer, or StorageRefused / StorageUnavailable with the step and status only. */
async function answerOf(step: string, call: () => Promise<Response>): Promise<Response> {
  let response: Response;
  try {
    response = await call();
  } catch {
    // The fetch error is left out: it may name the url.
    throw new StorageUnavailable(step);
  }
  // Only an upload link can meet a file that is already there (B500). The body goes no further.
  if (step === UPLOAD_STEP && !response.ok) {
    const body = await response.text().catch(() => "");
    if (isAlreadyStored(response.status, body)) {
      throw new StorageRefused(step, response.status, true);
    }
  }
  // The logo reader tells a file that is gone from a refusal (B454).
  if (step === LOGO_STEP && response.status === 400) {
    const body = await response.json().catch(() => null);
    if (goneBody.safeParse(body).success) throw new StorageRefused(step, 404);
  }
  if (REFUSED.has(response.status)) throw new StorageRefused(step, response.status);
  if (!response.ok) throw new StorageUnavailable(step, response.status);
  return response;
}

export function createSupabaseFileStorage(deps: SupabaseFileStorageDeps): FileStorage {
  const storageUrl = `${deps.url}/storage/v1`;

  const sign = async <T>(
    step: string,
    route: string,
    accessToken: string,
    body: unknown,
    schema: z.ZodType<T>,
  ): Promise<T> => {
    const response = await answerOf(step, () =>
      deps.fetch(`${storageUrl}${route}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          apikey: deps.publishableKey,
          authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      }),
    );
    const parsed = schema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) throw new StorageUnavailable(step, response.status);
    return parsed.data;
  };

  // Storage answers a path from /object on; the phone needs the whole url.
  const absolute = (relative: string) => `${storageUrl}${relative}`;
  const endsIn = (seconds: number) => new Date(Date.now() + seconds * 1000).toISOString();

  return {
    async signUpload({ bucket, path, accessToken }): Promise<SignedLink> {
      const answer = await sign(
        UPLOAD_STEP,
        `/object/upload/sign/${objectPath(bucket, path)}`,
        accessToken,
        {},
        uploadBody,
      );
      return { url: absolute(answer.url), expiresAt: endsIn(UPLOAD_LINK_SECONDS) };
    },
    async signRead({ bucket, path, accessToken, seconds, downloadName }): Promise<SignedLink> {
      const answer = await sign(
        "sign_read",
        `/object/sign/${objectPath(bucket, path)}`,
        accessToken,
        { expiresIn: seconds },
        readBody,
      );
      const url = absolute(answer.signedURL);
      return {
        // Added after signing, as storage-js does: Storage does not sign the name.
        url:
          downloadName === undefined ? url : `${url}&download=${encodeURIComponent(downloadName)}`,
        expiresAt: endsIn(seconds),
      };
    },
  };
}

/** Deletes with the secret key. Given only to the nightly cleanup (ADR 0015). */
export function createSupabaseStorageRemover(deps: SupabaseSecretKeyDeps): StorageRemover {
  const storageUrl = `${deps.url}/storage/v1`;
  return {
    async remove({ bucket, paths, signal }): Promise<void> {
      const key = deps.secretKey;
      if (!key?.startsWith("sb_secret_")) throw new StorageUnavailable("remove");
      await answerOf("remove", () =>
        deps.fetch(`${storageUrl}/object/${encodeURIComponent(bucket)}`, {
          method: "DELETE",
          headers: {
            "content-type": "application/json",
            // sb_secret_ keys are not JWTs: `apikey` only, like the auth-session adapter.
            apikey: key,
          },
          body: JSON.stringify({ prefixes: paths }),
          ...(signal ? { signal } : {}),
        }),
      );
    },
  };
}

/** The buckets the writer may save to (ADR 0015, approved on #515 and #667). */
const WRITER_BUCKETS = new Set(["exports", "invoices"]);

/**
 * Saves built files with the secret key. Given only to queue handlers: exports (B173) and invoice
 * PDFs (B410), ADR 0015. Any other bucket is refused before a call is made.
 */
export function createSupabaseStorageWriter(deps: SupabaseSecretKeyDeps): StorageWriter {
  const storageUrl = `${deps.url}/storage/v1`;
  return {
    async put({ bucket, path, bytes, mimeType, signal }): Promise<void> {
      if (!WRITER_BUCKETS.has(bucket)) throw new StorageRefused("put");
      const key = deps.secretKey;
      if (!key?.startsWith("sb_secret_")) throw new StorageUnavailable("put");
      await answerOf("put", () =>
        deps.fetch(`${storageUrl}/object/${objectPath(bucket, path)}`, {
          method: "POST",
          headers: { "content-type": mimeType, "x-upsert": "true", apikey: key },
          body: bytes,
          ...(signal ? { signal } : {}),
        }),
      );
    },
  };
}

/** The one bucket the logo reader may sign, and its longest link (ADR 0015, fourth use). */
const READER_BUCKET = "logos";
/** Its own cap, not the attachment one: a change there must not lengthen logo links. */
const LOGO_LINK_MAX_SECONDS = 300;
/** Only `<business_id>/<logo_id>`: two uuids, so no `..` or other folder can be signed. */
const LOGO_PATH =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** How long the link lives that only this process uses, for one read right away. */
const OWN_LINK_SECONDS = 60;

/** The body; stops reading once it is over LOGO_MAX_BYTES. */
async function logoBytesOf(response: Response): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    // Leaving the loop early also closes the connection.
    for await (const part of response.body ?? []) {
      size += part.byteLength;
      if (size > LOGO_MAX_BYTES) break;
      parts.push(part);
    }
  } catch {
    // The error is left out: it may name the url.
    throw new StorageUnavailable(LOGO_STEP);
  }
  if (size > LOGO_MAX_BYTES) throw new StorageRefused(LOGO_STEP);
  return new Uint8Array(Buffer.concat(parts));
}

/**
 * Signs short read links of business logos with the secret key (B318, Edan on #574), and reads a
 * logo through such a link (B454). Given only to the files module. Any other bucket, a path not
 * `<uuid>/<uuid>`, or a time not in 1..300 s is refused before a call is made.
 */
export function createSupabaseLogoReader(
  deps: SupabaseSecretKeyDeps & { secretKey: string },
): LogoReader {
  const storageUrl = `${deps.url}/storage/v1`;
  const key = deps.secretKey;
  async function sign(input: {
    bucket: string;
    path: string;
    seconds: number;
    signal?: AbortSignal;
  }): Promise<SignedLink> {
    const { bucket, path, seconds, signal } = input;
    const fair =
      bucket === READER_BUCKET &&
      LOGO_PATH.test(path) &&
      Number.isFinite(seconds) &&
      seconds > 0 &&
      seconds <= LOGO_LINK_MAX_SECONDS;
    if (!fair) throw new StorageRefused(LOGO_STEP);
    const response = await answerOf(LOGO_STEP, () =>
      deps.fetch(`${storageUrl}/object/sign/${objectPath(bucket, path)}`, {
        method: "POST",
        headers: { "content-type": "application/json", apikey: key },
        body: JSON.stringify({ expiresIn: seconds }),
        ...(signal ? { signal } : {}),
      }),
    );
    // A body that is not JSON becomes null, so it fails the parse as unavailable, not a throw.
    const parsed = readBody.safeParse(await response.json().catch(() => null));
    if (!parsed.success) throw new StorageUnavailable(LOGO_STEP, response.status);
    return {
      url: `${storageUrl}${parsed.data.signedURL}`,
      expiresAt: new Date(Date.now() + seconds * 1000).toISOString(),
    };
  }
  return {
    on: true,
    origin: new URL(deps.url).origin,
    signRead: async ({ bucket, path, seconds }) =>
      sign({ bucket, path, seconds, signal: AbortSignal.timeout(timeoutMs) }),
    async read({ bucket, path, signal }): Promise<Uint8Array> {
      const { url } = await sign({ bucket, path, seconds: OWN_LINK_SECONDS, signal });
      // No key here, and no redirect: the link is all this call may use.
      const file = await answerOf(LOGO_STEP, () => deps.fetch(url, { redirect: "error", signal }));
      return logoBytesOf(file);
    },
  };
}

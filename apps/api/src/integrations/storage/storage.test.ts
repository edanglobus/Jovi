// Spec: agent-os/specs/2026-12-15-1030-storage-base (integration `storage`: port, adapter, fake),
// 2026-12-24-0040-invoice-pdf-name (the download name of a read link).
import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadConfig } from "../../platform/config";
import { realVendors } from "../../platform/testing/cloud-env";
import * as storageIntegration from "./index";
import {
  createFakeFileStorage,
  createFileStorage,
  createLogoReader,
  createStorageRemover,
  createSupabaseFileStorage,
  createSupabaseStorageRemover,
  StorageRefused,
  StorageUnavailable,
  signed,
  signedRead,
} from "./index";

const SUPABASE_URL = "https://abc.supabase.co";
const PUBLISHABLE_KEY = "sb_publishable_fake_test_key";
const ACCESS_TOKEN = "caller-access-token-1";
const BUCKET = "job-media";
const PATH =
  "0193b6a0-7c00-7000-8000-00000000000a/0193b6a0-7c00-7000-8000-0000000000c1/0193b6a0-7c00-7000-8000-0000000000f1";
const UPLOAD_TOKEN = "signed-upload-token-1";
const READ_TOKEN = "signed-read-token-1";

// Required since B42.
const required = {
  TRUSTED_PROXY_COUNT: "1",
  LIMITS_HMAC_SECRET: "l".repeat(32),
  RESERVED_NAMES_HMAC_SECRET: "r".repeat(32),
};

interface FakeCall {
  method: string;
  path: string;
  body: Record<string, unknown> | undefined;
  headers: Headers;
}

type Answer = { status: number; body: unknown } | "network_error";

/** A fake Supabase Storage: answers by "METHOD /path" prefix and keeps every request. No network. */
function fakeSupabase(answers: Record<string, Answer>) {
  const calls: FakeCall[] = [];
  const fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const url = new globalThis.URL(String(input instanceof Request ? input.url : input));
    const method = (init?.method ?? "GET").toUpperCase();
    const text = typeof init?.body === "string" ? init.body : undefined;
    calls.push({
      method,
      path: decodeURIComponent(url.pathname),
      body: text ? JSON.parse(text) : undefined,
      headers: new Headers(init?.headers),
    });
    const key = `${method} ${decodeURIComponent(url.pathname)}`;
    const answer = Object.entries(answers).find(([prefix]) => key.startsWith(prefix))?.[1];
    if (answer === "network_error") throw new TypeError("fetch failed");
    if (!answer) return new Response(JSON.stringify({ message: "not faked" }), { status: 500 });
    return new Response(JSON.stringify(answer.body), {
      status: answer.status,
      headers: { "content-type": "application/json" },
    });
  };
  return { fetch: fetch as typeof globalThis.fetch, calls };
}

const uploadAnswer: Answer = {
  status: 200,
  body: { url: `/object/upload/sign/${BUCKET}/${PATH}?token=${UPLOAD_TOKEN}` },
};
const readAnswer: Answer = {
  status: 200,
  body: { signedURL: `/object/sign/${BUCKET}/${PATH}?token=${READ_TOKEN}` },
};

const adapter = (answers: Record<string, Answer>) => {
  const supabase = fakeSupabase(answers);
  const storage = createSupabaseFileStorage({
    url: SUPABASE_URL,
    publishableKey: PUBLISHABLE_KEY,
    fetch: supabase.fetch,
  });
  return { storage, calls: supabase.calls };
};

const failureOf = async (work: Promise<unknown>) => {
  try {
    await work;
  } catch (error) {
    return error as Error;
  }
  throw new Error("expected the call to fail");
};

// Spec: agent-os/specs/2026-12-26-2030-integration-safety
describe("Supabase storage links: time limit", () => {
  afterEach(() => vi.restoreAllMocks());

  it("given Storage never answers, when a link is signed, then the call stops after 10 seconds and throws StorageUnavailable", async () => {
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockImplementation(() => AbortSignal.abort(new DOMException("too slow", "TimeoutError")));
    const neverAnswers = ((_url: unknown, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        if (init?.signal?.aborted) reject(init.signal.reason);
      })) as typeof globalThis.fetch;
    const storage = createSupabaseFileStorage({
      url: SUPABASE_URL,
      publishableKey: PUBLISHABLE_KEY,
      fetch: neverAnswers,
    });
    const logos = createLogoReader(
      loadConfig({
        ...required,
        STORAGE_PROVIDER: "supabase",
        SUPABASE_URL,
        SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY,
        SUPABASE_SECRET_KEY: "sb_secret_fake_test_key",
      }),
      {
        fetch: neverAnswers,
      },
    );
    const file = { bucket: BUCKET, path: PATH, accessToken: ACCESS_TOKEN };

    await expect(storage.signUpload(file)).rejects.toBeInstanceOf(StorageUnavailable);
    await expect(storage.signRead({ ...file, seconds: 300 })).rejects.toBeInstanceOf(
      StorageUnavailable,
    );
    await expect(
      logos.signRead({ bucket: "logos", path: `${randomUUID()}/${randomUUID()}`, seconds: 300 }),
    ).rejects.toBeInstanceOf(StorageUnavailable);

    expect(timeout.mock.calls).toEqual([[10_000], [10_000], [10_000]]);
  }, 1_000);
});

describe("Supabase Storage adapter", () => {
  it("given a path, when an upload link is signed, then it posts to upload/sign with the caller's own token and the publishable key and answers an absolute Storage url that lasts 2 hours", async () => {
    const { storage, calls } = adapter({
      [`POST /storage/v1/object/upload/sign/${BUCKET}/${PATH}`]: uploadAnswer,
    });
    const before = Date.now();

    const link = await storage.signUpload({
      bucket: BUCKET,
      path: PATH,
      accessToken: ACCESS_TOKEN,
    });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.path).toBe(`/storage/v1/object/upload/sign/${BUCKET}/${PATH}`);
    expect(calls[0]?.headers.get("authorization")).toBe(`Bearer ${ACCESS_TOKEN}`);
    expect(calls[0]?.headers.get("apikey")).toBe(PUBLISHABLE_KEY);
    expect(link.url).toBe(
      `${SUPABASE_URL}/storage/v1/object/upload/sign/${BUCKET}/${PATH}?token=${UPLOAD_TOKEN}`,
    );
    const lasts = new Date(link.expiresAt).getTime() - before;
    expect(lasts).toBeGreaterThan(2 * 60 * 60 * 1000 - 5_000);
    expect(lasts).toBeLessThanOrEqual(2 * 60 * 60 * 1000 + 5_000);
  });

  it("given a path and 300 seconds, when a read link is signed, then it posts to object/sign with expiresIn 300 and the caller's token and answers an absolute url that ends in 300 seconds", async () => {
    const { storage, calls } = adapter({
      [`POST /storage/v1/object/sign/${BUCKET}/${PATH}`]: readAnswer,
    });
    const before = Date.now();

    const link = await storage.signRead({
      bucket: BUCKET,
      path: PATH,
      accessToken: ACCESS_TOKEN,
      seconds: 300,
    });

    expect(calls[0]?.path).toBe(`/storage/v1/object/sign/${BUCKET}/${PATH}`);
    expect(calls[0]?.body).toEqual({ expiresIn: 300 });
    expect(calls[0]?.headers.get("authorization")).toBe(`Bearer ${ACCESS_TOKEN}`);
    expect(calls[0]?.headers.get("apikey")).toBe(PUBLISHABLE_KEY);
    expect(link.url).toBe(
      `${SUPABASE_URL}/storage/v1/object/sign/${BUCKET}/${PATH}?token=${READ_TOKEN}`,
    );
    const lasts = new Date(link.expiresAt).getTime() - before;
    expect(lasts).toBeGreaterThan(295_000);
    expect(lasts).toBeLessThanOrEqual(305_000);
  });

  it.each([400, 401, 403, 404])(
    "given Storage answers %i, when a link is signed, then it fails with StorageRefused and no token in the message",
    async (status) => {
      const { storage } = adapter({
        "POST /storage/v1/object/": { status, body: { message: `bad ${ACCESS_TOKEN}` } },
      });

      const upload = await failureOf(
        storage.signUpload({ bucket: BUCKET, path: PATH, accessToken: ACCESS_TOKEN }),
      );
      const read = await failureOf(
        storage.signRead({ bucket: BUCKET, path: PATH, accessToken: ACCESS_TOKEN, seconds: 300 }),
      );

      for (const error of [upload, read]) {
        expect(error).toBeInstanceOf(StorageRefused);
        expect(`${error.message} ${error.stack}`).not.toContain(ACCESS_TOKEN);
      }
    },
  );

  it.each([
    ["a 503", { status: 503, body: { message: "down" } } as Answer],
    ["a network error", "network_error" as Answer],
  ])(
    "given Storage gives %s, when a link is signed, then it fails with StorageUnavailable and no token in the message",
    async (_name, answer) => {
      const { storage } = adapter({ "POST /storage/v1/object/": answer });

      const upload = await failureOf(
        storage.signUpload({ bucket: BUCKET, path: PATH, accessToken: ACCESS_TOKEN }),
      );
      const read = await failureOf(
        storage.signRead({ bucket: BUCKET, path: PATH, accessToken: ACCESS_TOKEN, seconds: 300 }),
      );

      for (const error of [upload, read]) {
        expect(error).toBeInstanceOf(StorageUnavailable);
        expect(`${error.message} ${error.stack}`).not.toContain(ACCESS_TOKEN);
      }
    },
  );
});

describe("the download name of a read link", () => {
  const read = { bucket: BUCKET, path: PATH, accessToken: ACCESS_TOKEN, seconds: 60 };
  const supabase = () =>
    adapter({ [`POST /storage/v1/object/sign/${BUCKET}/${PATH}`]: readAnswer });

  it("Given a download name, when Supabase signs a read link, then the url ends in `&download=Invoice%201042.pdf`, and the sign request has the same path and body as without a name", async () => {
    const { storage, calls } = supabase();

    await storage.signRead(read);
    const link = await storage.signRead({ ...read, downloadName: "Invoice 1042.pdf" });

    expect(link.url).toBe(
      `${SUPABASE_URL}/storage/v1/object/sign/${BUCKET}/${PATH}?token=${READ_TOKEN}&download=Invoice%201042.pdf`,
    );
    const [without, withName] = calls.map(({ method, path, body }) => ({ method, path, body }));
    expect(calls).toHaveLength(2);
    expect(withName).toEqual(without);
  });

  it("Given a name with a slash, a quote, a line break, `&` and `#`, when a read link is signed, then the url has one `download` value that decodes to that name, and its path and `token` do not change", async () => {
    const downloadName = 'a/../b "c"\r\nd&token=other&download=e#f.pdf';
    const { storage } = supabase();
    const fake = createFakeFileStorage();

    const plain = new URL((await storage.signRead(read)).url);
    const named = new URL((await storage.signRead({ ...read, downloadName })).url);
    const plainFake = new URL((await fake.signRead(read)).url);
    const namedFake = new URL((await fake.signRead({ ...read, downloadName })).url);

    for (const [url, without] of [
      [named, plain],
      [namedFake, plainFake],
    ] as const) {
      expect(url.searchParams.getAll("download")).toEqual([downloadName]);
      expect(url.pathname).toBe(without.pathname);
      expect(url.searchParams.getAll("token")).toHaveLength(1);
      expect(url.hash).toBe("");
    }
    expect(named.searchParams.get("token")).toBe(READ_TOKEN);
    // The fake makes a new token for each link.
    expect(namedFake.searchParams.get("token")).toMatch(/^fake-[0-9a-f-]{36}$/);
  });

  it("Given no download name, when Supabase or the fake signs a read link, then the url has no `download`", async () => {
    const fake = createFakeFileStorage();

    const links = [await supabase().storage.signRead(read), await fake.signRead(read)];

    for (const link of links) expect(link.url).not.toContain("download");
    expect(fake.calls).toStrictEqual([{ op: "signRead", ...read }]);
  });

  it("Given a download name, when the fake signs a read link, then the url has it and the call is kept with it", async () => {
    const fake = createFakeFileStorage();

    const link = await fake.signRead({ ...read, downloadName: "Invoice 1042.pdf" });

    expect(link.url).toMatch(/&download=Invoice%201042\.pdf$/);
    expect(fake.calls).toEqual([{ op: "signRead", ...read, downloadName: "Invoice 1042.pdf" }]);
  });
});

// Spec: agent-os/specs/2026-12-23-2335-photo-upload-try-again (B500).
describe("a link for a file Storage already has", () => {
  it.each(["409", 409])(
    "given Storage answers a Duplicate (`statusCode` %j) to the link request, when an upload link is signed, then the failure says `already_there`, and no body, path or token is in it",
    async (statusCode) => {
      const message = "The resource already exists";
      const { storage } = adapter({
        "POST /storage/v1/object/upload/sign/": {
          status: 400,
          body: { statusCode, error: "Duplicate", message },
        },
      });

      const answer = await signed(() =>
        storage.signUpload({ bucket: BUCKET, path: PATH, accessToken: ACCESS_TOKEN }),
      );

      expect(answer).toEqual({
        ok: false,
        failure: { reason: "already_there", step: "sign_upload", status: 400 },
      });
      for (const secret of [message, "Duplicate", PATH, ACCESS_TOKEN]) {
        expect(JSON.stringify(answer)).not.toContain(secret);
      }
    },
  );

  it.each([
    { said: "a Duplicate", status: 400, statusCode: "409", reason: "refused" },
    { said: "HTTP 409", status: 409, statusCode: "409", reason: "unavailable" },
  ])(
    "given Storage answers $said to a read link request, when it is signed, then the failure is still `$reason`, never `already_there`",
    async ({ status, statusCode, reason }) => {
      const { storage } = adapter({
        "POST /storage/v1/object/sign/": { status, body: { statusCode, error: "Duplicate" } },
      });

      const answer = await signed(() =>
        storage.signRead({ bucket: BUCKET, path: PATH, accessToken: ACCESS_TOKEN, seconds: 300 }),
      );

      expect(answer).toEqual({ ok: false, failure: { reason, step: "sign_read", status } });
    },
  );
});

describe("fake Storage", () => {
  it("given the fake has the file already, when a link is signed, then an upload says `already_there` and `signedRead` only `refused`", async () => {
    const storage = createFakeFileStorage();
    storage.fail = "already_there";
    const upload = () => storage.signUpload({ bucket: BUCKET, path: PATH, accessToken: "t" });

    const asUpload = await signed(upload);
    const asRead = await signedRead(upload);

    const failure = { step: "sign_upload", status: 400 };
    expect(asUpload).toEqual({ ok: false, failure: { reason: "already_there", ...failure } });
    expect(asRead).toEqual({ ok: false, failure: { reason: "refused", ...failure } });
  });

  it("given a path, when an upload link is signed, then the link points at the bucket and path and the call is kept", async () => {
    const storage = createFakeFileStorage();

    const link = await storage.signUpload({
      bucket: BUCKET,
      path: PATH,
      accessToken: ACCESS_TOKEN,
    });

    expect(new URL(link.url).pathname).toContain(`/${BUCKET}/${PATH}`);
    expect(new Date(link.expiresAt).getTime()).toBeGreaterThan(Date.now());
    expect(storage.calls).toEqual([
      { op: "signUpload", bucket: BUCKET, path: PATH, accessToken: ACCESS_TOKEN },
    ]);
  });

  it("given 300 seconds, when a read link is signed, then it ends in 300 seconds and the call is kept", async () => {
    const storage = createFakeFileStorage();
    const before = Date.now();

    const link = await storage.signRead({
      bucket: BUCKET,
      path: PATH,
      accessToken: ACCESS_TOKEN,
      seconds: 300,
    });

    expect(new URL(link.url).pathname).toContain(`/${BUCKET}/${PATH}`);
    const lasts = new Date(link.expiresAt).getTime() - before;
    expect(lasts).toBeGreaterThan(295_000);
    expect(lasts).toBeLessThanOrEqual(305_000);
    expect(storage.calls).toEqual([
      { op: "signRead", bucket: BUCKET, path: PATH, accessToken: ACCESS_TOKEN, seconds: 300 },
    ]);
  });

  it("given the fake is set to fail, when a link is signed, then it throws the matching error", async () => {
    const storage = createFakeFileStorage();

    storage.fail = "unavailable";
    const down = await failureOf(
      storage.signUpload({ bucket: BUCKET, path: PATH, accessToken: ACCESS_TOKEN }),
    );
    storage.fail = "refused";
    const refused = await failureOf(
      storage.signRead({ bucket: BUCKET, path: PATH, accessToken: ACCESS_TOKEN, seconds: 300 }),
    );

    expect(down).toBeInstanceOf(StorageUnavailable);
    expect(refused).toBeInstanceOf(StorageRefused);
  });
});

describe("picking the Storage adapter", () => {
  it("uses the fake when STORAGE_PROVIDER is not set", async () => {
    const storage = createFileStorage(loadConfig(required));

    const link = await storage.signUpload({
      bucket: BUCKET,
      path: PATH,
      accessToken: ACCESS_TOKEN,
    });

    expect(link.url).toContain(`/${BUCKET}/${PATH}`);
  });

  it("given APP_ENV staging or prod and no STORAGE_PROVIDER, when a link is signed, then it throws StorageUnavailable and hands out no fake link", async () => {
    for (const APP_ENV of ["staging", "prod"]) {
      const storage = createFileStorage(loadConfig({ ...required, ...realVendors, APP_ENV }));

      const upload = storage.signUpload({ bucket: BUCKET, path: PATH, accessToken: ACCESS_TOKEN });
      const read = storage.signRead({
        bucket: BUCKET,
        path: PATH,
        accessToken: ACCESS_TOKEN,
        seconds: 300,
      });

      await expect(upload, APP_ENV).rejects.toBeInstanceOf(StorageUnavailable);
      await expect(read, APP_ENV).rejects.toBeInstanceOf(StorageUnavailable);
    }
  });

  it("given APP_ENV dev and no STORAGE_PROVIDER, when a link is signed, then the fake signs it", async () => {
    const storage = createFileStorage(loadConfig({ ...required, APP_ENV: "dev" }));

    const link = await storage.signUpload({
      bucket: BUCKET,
      path: PATH,
      accessToken: ACCESS_TOKEN,
    });

    expect(link.url).toContain(`/${BUCKET}/${PATH}`);
  });

  it("refuses supabase without the url and an sb_publishable_ key", () => {
    expect(() => loadConfig({ ...required, STORAGE_PROVIDER: "supabase" })).toThrow(
      /SUPABASE_PUBLISHABLE_KEY/,
    );
    expect(() =>
      loadConfig({
        ...required,
        STORAGE_PROVIDER: "supabase",
        SUPABASE_URL,
        SUPABASE_PUBLISHABLE_KEY: "sb_secret_wrong_key",
      }),
    ).toThrow(/SUPABASE_PUBLISHABLE_KEY/);
  });

  it("uses the Supabase adapter with the url and the publishable key", async () => {
    const supabase = fakeSupabase({ "POST /storage/v1/object/upload/sign/": uploadAnswer });
    const storage = createFileStorage(
      loadConfig({
        ...required,
        STORAGE_PROVIDER: "supabase",
        SUPABASE_URL,
        SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY,
      }),
      { fetch: supabase.fetch },
    );

    await storage.signUpload({ bucket: BUCKET, path: PATH, accessToken: ACCESS_TOKEN });

    expect(supabase.calls[0]?.headers.get("apikey")).toBe(PUBLISHABLE_KEY);
  });
});

// Spec: agent-os/specs/2026-12-18-2311-storage-nightly-cleanup (B174, acceptance "Storage port").
describe("removing files", () => {
  const SECRET_KEY = "sb_secret_fake_test_key";
  const EXPORT_PATHS = [
    "0193b6a0-7c00-7000-8000-00000000000a/report-1.csv",
    "0193b6a0-7c00-7000-8000-00000000000a/report-2.csv",
  ];

  // null: no key (undefined would take the default).
  const remover = (answers: Record<string, Answer>, secretKey: string | null = SECRET_KEY) => {
    const supabase = fakeSupabase(answers);
    const storage = createSupabaseStorageRemover({
      url: SUPABASE_URL,
      secretKey: secretKey ?? undefined,
      fetch: supabase.fetch,
    });
    return { storage, calls: supabase.calls };
  };

  it("given STORAGE_PROVIDER supabase with a secret key, when the request-path storage is built, then it has no `remove` (only the cleanup's remover does)", () => {
    const config = loadConfig({
      ...required,
      STORAGE_PROVIDER: "supabase",
      SUPABASE_URL,
      SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY,
      SUPABASE_SECRET_KEY: SECRET_KEY,
    });

    const storage = createFileStorage(config);

    expect("remove" in storage).toBe(false);
    expect(typeof createStorageRemover(config).remove).toBe("function");
  });

  it("given the Supabase adapter with a secret key, when `remove` runs, then it sends `DELETE /storage/v1/object/<bucket>` with `{ prefixes }` and the key as `apikey`", async () => {
    const { storage, calls } = remover({
      "DELETE /storage/v1/object/exports": { status: 200, body: [] },
    });

    await storage.remove({ bucket: "exports", paths: EXPORT_PATHS });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.method).toBe("DELETE");
    expect(calls[0]?.path).toBe("/storage/v1/object/exports");
    expect(calls[0]?.body).toEqual({ prefixes: EXPORT_PATHS });
    expect(calls[0]?.headers.get("apikey")).toBe(SECRET_KEY);
  });

  it("given STORAGE_PROVIDER supabase and SUPABASE_SECRET_KEY in config, when `remove` runs, then the secret key goes as `apikey`", async () => {
    const supabase = fakeSupabase({ "DELETE /storage/v1/object/": { status: 200, body: [] } });
    const storage = createStorageRemover(
      loadConfig({
        ...required,
        STORAGE_PROVIDER: "supabase",
        SUPABASE_URL,
        SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY,
        SUPABASE_SECRET_KEY: SECRET_KEY,
      }),
      { fetch: supabase.fetch },
    );

    await storage.remove({ bucket: "exports", paths: EXPORT_PATHS });

    expect(supabase.calls[0]?.headers.get("apikey")).toBe(SECRET_KEY);
  });

  it.each([
    [403, StorageRefused],
    [503, StorageUnavailable],
  ])(
    "given the Supabase adapter answers %i, when `remove` runs, then it throws `StorageRefused` or `StorageUnavailable` with no path, key or url in the message",
    async (status, kind) => {
      const { storage } = remover({
        "DELETE /storage/v1/object/": { status, body: { message: `bad ${EXPORT_PATHS[0]}` } },
      });

      const error = await failureOf(storage.remove({ bucket: "exports", paths: EXPORT_PATHS }));

      expect(error).toBeInstanceOf(kind);
      const text = `${error.message} ${error.stack}`;
      for (const secret of [...EXPORT_PATHS, SECRET_KEY, SUPABASE_URL]) {
        expect(text).not.toContain(secret);
      }
    },
  );

  it.each([
    ["no key", null],
    ["a publishable key", PUBLISHABLE_KEY],
  ])(
    "given no `sb_secret_` key (%s), when `remove` runs, then it throws `StorageUnavailable`",
    async (_name, secretKey) => {
      const { storage, calls } = remover(
        { "DELETE /storage/v1/object/": { status: 200, body: [] } },
        secretKey,
      );

      const error = await failureOf(storage.remove({ bucket: "exports", paths: EXPORT_PATHS }));

      expect(error).toBeInstanceOf(StorageUnavailable);
      expect(calls).toHaveLength(0);
    },
  );

  it("given the fake with `fail` set, when `remove` runs, then it throws like the sign calls", async () => {
    const storage = createFakeFileStorage();

    await storage.remove({ bucket: "exports", paths: EXPORT_PATHS });
    storage.fail = "unavailable";
    const down = await failureOf(storage.remove({ bucket: "imports", paths: ["a/b"] }));
    storage.fail = "refused";
    const refused = await failureOf(storage.remove({ bucket: "imports", paths: ["a/b"] }));

    expect(storage.calls[0]).toEqual({ op: "remove", bucket: "exports", paths: EXPORT_PATHS });
    expect(down).toBeInstanceOf(StorageUnavailable);
    expect(refused).toBeInstanceOf(StorageRefused);
  });

  it("given APP_ENV staging and no STORAGE_PROVIDER, when `remove` runs, then it throws `StorageUnavailable`", async () => {
    const storage = createStorageRemover(
      loadConfig({ ...required, ...realVendors, APP_ENV: "staging" }),
    );

    const error = await failureOf(storage.remove({ bucket: "exports", paths: EXPORT_PATHS }));

    expect(error).toBeInstanceOf(StorageUnavailable);
  });
});

// B173: the export handler saves the built file with the secret key (ADR 0015), through a port of
// its own. Spec: agent-os/specs/2026-12-20-1910-large-export-queue
describe("writing files (StorageWriter)", () => {
  const SECRET_KEY = "sb_secret_fake_test_key";
  const EXPORT_PATH =
    "0193b6a0-7c00-7000-8000-00000000000a/0193b6a0-7c00-7000-8000-0000000000e1.xlsx";
  const BYTES = new TextEncoder().encode("fake workbook");
  const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

  type Writer = {
    put(input: {
      bucket: string;
      path: string;
      bytes: Uint8Array;
      mimeType: string;
      signal?: AbortSignal;
    }): Promise<void>;
  };
  const factories = storageIntegration as unknown as Record<
    string,
    ((...args: unknown[]) => Writer) | undefined
  >;
  const config = (more: Record<string, string> = {}) =>
    loadConfig({
      ...required,
      STORAGE_PROVIDER: "supabase",
      SUPABASE_URL,
      SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY,
      SUPABASE_SECRET_KEY: SECRET_KEY,
      ...more,
    });
  const writer = (answers: Record<string, Answer>) => {
    const supabase = fakeSupabase(answers);
    const make = factories.createStorageWriter;
    if (!make) throw new Error("createStorageWriter is not exported from integrations/storage");
    return { storage: make(config(), { fetch: supabase.fetch }), calls: supabase.calls };
  };

  it("given the Supabase adapter with a secret key, when `put` runs, then it sends `POST /storage/v1/object/<bucket>/<path>` with `x-upsert: true`, the mime type and the key as `apikey`", async () => {
    const { storage, calls } = writer({
      [`POST /storage/v1/object/exports/${EXPORT_PATH}`]: { status: 200, body: { Key: "x" } },
    });

    await storage.put({ bucket: "exports", path: EXPORT_PATH, bytes: BYTES, mimeType: XLSX });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.path).toBe(`/storage/v1/object/exports/${EXPORT_PATH}`);
    expect(calls[0]?.headers.get("x-upsert")).toBe("true");
    expect(calls[0]?.headers.get("content-type")).toBe(XLSX);
    expect(calls[0]?.headers.get("apikey")).toBe(SECRET_KEY);
  });

  it.each(["imports", "job-media", "receipts", "exports2", ""])(
    "given the Supabase adapter with a secret key, when `put` names bucket %j (not `exports`), then it throws `StorageRefused` and sends nothing (ADR 0015, approved #515)",
    async (bucket) => {
      const { storage, calls } = writer({
        "POST /storage/v1/object/": { status: 200, body: { Key: "x" } },
      });

      const error = await failureOf(
        storage.put({ bucket, path: EXPORT_PATH, bytes: BYTES, mimeType: XLSX }),
      );

      expect(error).toBeInstanceOf(StorageRefused);
      expect(calls).toEqual([]);
    },
  );

  // Spec: agent-os/specs/2026-12-22-2107-invoice-pdf-email
  it("Given the Storage writer, when it gets a bucket other than `exports` and `invoices`, then it refuses before a call is made", async () => {
    const { storage, calls } = writer({
      "POST /storage/v1/object/": { status: 200, body: { Key: "x" } },
    });
    const save = (bucket: string) =>
      storage.put({ bucket, path: EXPORT_PATH, bytes: BYTES, mimeType: "application/pdf" });

    for (const bucket of ["logos", "job-media", "invoices2", "invoice", ""]) {
      expect(await failureOf(save(bucket))).toBeInstanceOf(StorageRefused);
    }
    expect(calls).toEqual([]);
    await save("invoices");
    await save("exports");

    expect(calls).toHaveLength(2);
  });

  it.each([
    [403, StorageRefused],
    [503, StorageUnavailable],
  ])(
    "given the Supabase adapter answers %i, when `put` runs, then it throws `StorageRefused` or `StorageUnavailable` with no path, key or url in the message",
    async (status, kind) => {
      const { storage } = writer({
        "POST /storage/v1/object/": { status, body: { message: `bad ${EXPORT_PATH}` } },
      });

      const error = await failureOf(
        storage.put({ bucket: "exports", path: EXPORT_PATH, bytes: BYTES, mimeType: XLSX }),
      );

      expect(error).toBeInstanceOf(kind);
      const text = `${error.message} ${error.stack}`;
      for (const secret of [EXPORT_PATH, SECRET_KEY, SUPABASE_URL]) {
        expect(text).not.toContain(secret);
      }
    },
  );

  it('given the fake, when `put` runs, then the call is kept as `{ op: "put" }`, and with `fail` set it throws like the sign calls', async () => {
    const storage = createFakeFileStorage() as unknown as Writer & {
      calls: Record<string, unknown>[];
      fail: "refused" | "unavailable" | undefined;
    };

    await storage.put({ bucket: "exports", path: EXPORT_PATH, bytes: BYTES, mimeType: XLSX });
    storage.fail = "unavailable";
    const down = await failureOf(
      storage.put({ bucket: "exports", path: EXPORT_PATH, bytes: BYTES, mimeType: XLSX }),
    );

    expect(storage.calls[0]).toMatchObject({ op: "put", bucket: "exports", path: EXPORT_PATH });
    expect(down).toBeInstanceOf(StorageUnavailable);
  });

  it("given APP_ENV staging and no STORAGE_PROVIDER, when `put` runs, then it throws `StorageUnavailable`", async () => {
    const make = factories.createStorageWriter;
    if (!make) throw new Error("createStorageWriter is not exported from integrations/storage");
    const storage = make(loadConfig({ ...required, ...realVendors, APP_ENV: "staging" }));

    const error = await failureOf(
      storage.put({ bucket: "exports", path: EXPORT_PATH, bytes: BYTES, mimeType: XLSX }),
    );

    expect(error).toBeInstanceOf(StorageUnavailable);
  });
});

// B318: the real logo reader with the secret key, `logos` only, 300 s at most (ADR 0015, fourth
// allowed use; Edan on #574). Spec: agent-os/specs/2026-12-21-2227-logo-reader
describe("logo reader (LogoReader)", () => {
  const SECRET_KEY = "sb_secret_fake_test_key";
  const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
  const LOGO = "0193b6a0-7c00-7000-8000-0000000000d1";
  const LOGO_PATH = `${BUSINESS}/${LOGO}`;
  const LOGO_TOKEN = "signed-logo-token-1";

  type Reader = {
    on: boolean;
    origin: string | null;
    signRead(input: { bucket: string; path: string; seconds: number }): Promise<{
      url: string;
      expiresAt: string;
    }>;
  };
  const factories = storageIntegration as unknown as Record<
    string,
    ((...args: unknown[]) => Reader) | undefined
  >;
  const build = (env: Record<string, string>, fetch?: typeof globalThis.fetch) => {
    const make = factories.createLogoReader;
    if (!make) throw new Error("createLogoReader is not exported from integrations/storage");
    return make(loadConfig({ ...required, ...env }), fetch ? { fetch } : {});
  };
  const supabaseEnv = (secretKey: string | null = SECRET_KEY): Record<string, string> => ({
    STORAGE_PROVIDER: "supabase",
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY,
    ...(secretKey === null ? {} : { SUPABASE_SECRET_KEY: secretKey }),
  });
  const logoAnswer: Answer = {
    status: 200,
    body: { signedURL: `/object/sign/logos/${LOGO_PATH}?token=${LOGO_TOKEN}` },
  };
  const reader = (answers: Record<string, Answer>) => {
    const supabase = fakeSupabase(answers);
    return { reader: build(supabaseEnv(), supabase.fetch), calls: supabase.calls };
  };

  it("given the Supabase logo reader with an `sb_secret_` key, when it signs `logos/<b>/<l>` for 300 seconds, then it sends `POST /storage/v1/object/sign/logos/<b>/<l>` with `{ expiresIn: 300 }` and the key as `apikey`, and answers an absolute https link and `expiresAt` 300 seconds ahead", async () => {
    const { reader: logos, calls } = reader({ "POST /storage/v1/object/sign/": logoAnswer });
    const before = Date.now();

    const link = await logos.signRead({ bucket: "logos", path: LOGO_PATH, seconds: 300 });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.path).toBe(`/storage/v1/object/sign/logos/${LOGO_PATH}`);
    expect(calls[0]?.body).toEqual({ expiresIn: 300 });
    expect(calls[0]?.headers.get("apikey")).toBe(SECRET_KEY);
    expect(calls[0]?.headers.get("authorization")).toBeNull();
    expect(link.url).toBe(
      `${SUPABASE_URL}/storage/v1/object/sign/logos/${LOGO_PATH}?token=${LOGO_TOKEN}`,
    );
    const ahead = Date.parse(link.expiresAt) - before;
    expect(ahead).toBeGreaterThanOrEqual(299_000);
    expect(ahead).toBeLessThanOrEqual(301_000);
  });

  it.each(["job-media", "receipts", "exports", "imports"])(
    "given the Supabase logo reader, when it is asked to sign a path in any bucket but `logos` (%s), then it throws `StorageRefused` and no request is sent",
    async (bucket) => {
      const { reader: logos, calls } = reader({ "POST /storage/v1/object/sign/": logoAnswer });

      const error = await failureOf(logos.signRead({ bucket, path: LOGO_PATH, seconds: 300 }));

      expect(error).toBeInstanceOf(StorageRefused);
      expect(calls).toEqual([]);
    },
  );

  it.each([301, 3600, 604_800])(
    "given the Supabase logo reader, when it is asked for more than 300 seconds (%i), then it throws `StorageRefused` and no request is sent",
    async (seconds) => {
      const { reader: logos, calls } = reader({ "POST /storage/v1/object/sign/": logoAnswer });

      const error = await failureOf(logos.signRead({ bucket: "logos", path: LOGO_PATH, seconds }));

      expect(error).toBeInstanceOf(StorageRefused);
      expect(calls).toEqual([]);
    },
  );

  it.each([
    ["zero seconds", "logos", LOGO_PATH, 0],
    ["negative seconds", "logos", LOGO_PATH, -5],
    ["not a number of seconds", "logos", LOGO_PATH, Number.NaN],
    ["a path with no logo id", "logos", BUSINESS, 300],
    ["a path one folder up", "logos", `${BUSINESS}/../${LOGO}`, 300],
    ["a path with an extra part", "logos", `${LOGO_PATH}/x`, 300],
    ["a path that is not two uuids", "logos", "abc/def", 300],
    ["an empty bucket", "", LOGO_PATH, 300],
  ] as const)(
    "given the Supabase logo reader, when it is asked with %s, then it throws `StorageRefused` and no request is sent",
    async (_case, bucket, path, seconds) => {
      const { reader: logos, calls } = reader({ "POST /storage/v1/object/sign/": logoAnswer });

      const error = await failureOf(logos.signRead({ bucket, path, seconds }));

      expect(error).toBeInstanceOf(StorageRefused);
      expect(calls).toEqual([]);
    },
  );

  it("given the Supabase logo reader, when its object is read, then it has only `on`, `origin`, `read` and `signRead` (no upload, put or remove), and every request to sign is a `POST` to `/storage/v1/object/sign/logos/...`", async () => {
    const { reader: logos, calls } = reader({ "POST /storage/v1/object/sign/": logoAnswer });

    await logos.signRead({ bucket: "logos", path: LOGO_PATH, seconds: 300 });
    await logos.signRead({ bucket: "logos", path: LOGO_PATH, seconds: 60 });
    await failureOf(logos.signRead({ bucket: "job-media", path: LOGO_PATH, seconds: 300 }));

    // `read` came with the invoice PDF (B454); its calls are checked below.
    expect(Object.keys(logos).sort()).toEqual(["on", "origin", "read", "signRead"]);
    expect(calls).toHaveLength(2);
    for (const call of calls) {
      expect(call.method).toBe("POST");
      expect(call.path.startsWith("/storage/v1/object/sign/logos/")).toBe(true);
    }
  });

  it.each([
    ["400", { status: 400, body: { message: `bad ${LOGO_PATH}` } } as Answer, StorageRefused],
    ["403", { status: 403, body: { message: `bad ${LOGO_PATH}` } } as Answer, StorageRefused],
    ["404", { status: 404, body: { message: `no ${LOGO_PATH}` } } as Answer, StorageRefused],
    ["500", { status: 500, body: { message: `down ${LOGO_PATH}` } } as Answer, StorageUnavailable],
    ["503", { status: 503, body: { message: `down ${LOGO_PATH}` } } as Answer, StorageUnavailable],
    ["junk", { status: 200, body: { nope: LOGO_PATH } } as Answer, StorageUnavailable],
    ["no answer", "network_error" as Answer, StorageUnavailable],
  ])(
    "given Storage answers %s, when the reader signs, then it throws `StorageRefused` (400, 403, 404) or `StorageUnavailable` (5xx, junk, no answer), and the message holds no key, path, url or body",
    async (_name, answer, kind) => {
      const { reader: logos } = reader({ "POST /storage/v1/object/sign/": answer });

      const error = await failureOf(
        logos.signRead({ bucket: "logos", path: LOGO_PATH, seconds: 300 }),
      );

      expect(error).toBeInstanceOf(kind);
      const text = `${error.message} ${error.stack}`;
      for (const secret of [SECRET_KEY, LOGO_PATH, BUSINESS, LOGO, SUPABASE_URL, "bad ", "down "]) {
        expect(text).not.toContain(secret);
      }
    },
  );

  it("given the Supabase logo reader, when it is read, then `on` is true and `origin` is the origin of `SUPABASE_URL`", () => {
    const supabase = fakeSupabase({});
    const make = factories.createLogoReader;
    if (!make) throw new Error("createLogoReader is not exported from integrations/storage");

    const logos = make(loadConfig({ ...required, ...supabaseEnv() }), { fetch: supabase.fetch });

    expect(logos.on).toBe(true);
    expect(logos.origin).toBe(new URL(SUPABASE_URL).origin);
  });

  it("given `STORAGE_PROVIDER=supabase`, `SUPABASE_URL` and an `sb_secret_` `SUPABASE_SECRET_KEY`, when the logo reader is built, then it is the Supabase reader (`on` true)", async () => {
    const supabase = fakeSupabase({ "POST /storage/v1/object/sign/": logoAnswer });

    const logos = build(supabaseEnv(), supabase.fetch);

    expect(logos.on).toBe(true);
    await logos.signRead({ bucket: "logos", path: LOGO_PATH, seconds: 300 });
    expect(supabase.calls).toHaveLength(1);
  });

  it.each([
    ["STORAGE_PROVIDER=fake", (env: string) => ({ APP_ENV: env, STORAGE_PROVIDER: "fake" })],
    ["no secret key", (env: string) => ({ APP_ENV: env, ...supabaseEnv(null) })],
    ["a publishable key", (env: string) => ({ APP_ENV: env, ...supabaseEnv(PUBLISHABLE_KEY) })],
    [
      "a legacy service_role JWT",
      (env: string) => ({ APP_ENV: env, ...supabaseEnv("eyJhbGciOiJIUzI1NiJ9.service_role.sig") }),
    ],
  ])(
    "given %s, when the logo reader is built, then it is `off` (as today) in every `APP_ENV`",
    async (_name, envOf) => {
      const supabase = fakeSupabase({ "POST /storage/v1/object/sign/": logoAnswer });
      const make = factories.createLogoReader;
      if (!make) throw new Error("createLogoReader is not exported from integrations/storage");

      const readers = ["local", "dev", "staging", "prod"].map((env) =>
        make(loadConfig({ ...required, ...realVendors, ...envOf(env) }), {
          fetch: supabase.fetch,
        }),
      );

      for (const logos of readers) {
        expect(logos.on).toBe(false);
        expect(logos.origin).toBeNull();
        await expect(
          logos.signRead({ bucket: "logos", path: LOGO_PATH, seconds: 300 }),
        ).rejects.toBeInstanceOf(StorageUnavailable);
      }
      expect(supabase.calls).toEqual([]);
    },
  );
});

// B454. Spec: agent-os/specs/2026-12-26-1700-invoice-logo
describe("the logo reader reads bytes (B454)", () => {
  const SECRET_KEY = "sb_secret_fake_test_key";
  const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
  const LOGO_PATH = `${BUSINESS}/0193b6a0-7c00-7000-8000-0000000000d1`;
  const TOKEN = "signed-logo-token-1";
  const LINK = `/object/sign/logos/${LOGO_PATH}?token=${TOKEN}`;
  const MB = 1024 * 1024;

  type Read = (input: { bucket: string; path: string; signal: AbortSignal }) => Promise<Uint8Array>;

  /** Signs on POST; the GET of the link answers what `file` gives. */
  function setup(file: () => Response, sign = () => Response.json({ signedURL: LINK })) {
    const calls: {
      method: string;
      url: string;
      headers: Headers;
      redirect: string | undefined;
      signal: AbortSignal | null | undefined;
    }[] = [];
    /** Set to the call that never answers until its own signal stops it. */
    const hang: { on?: "POST" | "GET" } = {};
    const fetch = async (input: string | URL | Request, init?: RequestInit) => {
      const method = (init?.method ?? "GET").toUpperCase();
      calls.push({
        method,
        url: String(input),
        headers: new Headers(init?.headers),
        redirect: init?.redirect,
        signal: init?.signal,
      });
      if (method === hang.on) {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        });
      }
      return method === "POST" ? sign() : file();
    };
    const make = storageIntegration.createLogoReader;
    const reader = make(
      loadConfig({
        ...required,
        STORAGE_PROVIDER: "supabase",
        SUPABASE_URL,
        SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY,
        SUPABASE_SECRET_KEY: SECRET_KEY,
      }),
      { fetch: fetch as typeof globalThis.fetch },
    ) as unknown as { read: Read };
    const read = (
      bucket = "logos",
      path = LOGO_PATH,
      signal: AbortSignal = new AbortController().signal,
    ) => reader.read({ bucket, path, signal });
    return { read, calls, hang };
  }

  it("Given the logo reader, when it reads bytes, then it sends the key only to sign, never to the link, and follows no redirect", async () => {
    const { read, calls } = setup(() => new Response(new Uint8Array([1, 2, 3])));

    const bytes = await read();

    expect([...bytes]).toEqual([1, 2, 3]);
    expect(calls.map((call) => call.method)).toEqual(["POST", "GET"]);
    expect(calls[0]?.headers.get("apikey")).toBe(SECRET_KEY);
    const [, get] = calls;
    expect(get?.url).toBe(`${SUPABASE_URL}/storage/v1${LINK}`);
    expect([...(get?.headers.values() ?? [])].join(" ")).not.toContain(SECRET_KEY);
    expect(get?.headers.has("apikey")).toBe(false);
    expect(get?.headers.has("authorization")).toBe(false);
    expect(["error", "manual"]).toContain(get?.redirect);

    const moved = setup(
      () => new Response(null, { status: 302, headers: { location: "https://elsewhere.test/x" } }),
    );
    await expect(moved.read()).rejects.toThrow();
    expect(moved.calls).toHaveLength(2);
  });

  it.each([
    ["another bucket", "job-media", LOGO_PATH],
    ["an empty bucket", "", LOGO_PATH],
    ["one folder up", "logos", `${BUSINESS}/../secret`],
    ["an extra part", "logos", `${LOGO_PATH}/x`],
    ["one uuid", "logos", BUSINESS],
  ])(
    "Given any bucket but logos, or a path that is not two uuids, when it reads bytes, then it is refused before a call (%s)",
    async (_case, bucket, path) => {
      const { read, calls } = setup(() => new Response("x"));

      const reading = read(bucket, path);

      await expect(reading).rejects.toBeInstanceOf(StorageRefused);
      expect(calls).toEqual([]);
    },
  );

  it.each([
    ["the sign call", "POST", 1],
    ["the file call", "GET", 2],
  ] as const)(
    "Given Storage never answers, when the signal stops, then the read ends as unavailable: both calls get the signal (%s)",
    async (_case, method, count) => {
      const { read, calls, hang } = setup(() => new Response("x"));
      hang.on = method;
      const stop = new AbortController();

      const reading = failureOf(read("logos", LOGO_PATH, stop.signal));
      await vi.waitFor(() => expect(calls).toHaveLength(count));
      stop.abort();

      expect(await reading).toBeInstanceOf(StorageUnavailable);
      expect(calls.map((call) => call.signal)).toEqual(Array(count).fill(stop.signal));
    },
  );

  const answer = (status: number, error: string) => () =>
    Response.json({ statusCode: "404", error, message: `no ${LOGO_PATH}` }, { status });
  const file = () => new Response("x");
  it.each([
    ["sign, 400 with 404 in the body", [file, answer(400, "not_found")], 404],
    ["sign, 404", [file, answer(404, "not_found")], 404],
    ["file, 400 with 404 in the body", [answer(400, "not_found")], 404],
    ["no such bucket", [file, answer(400, "Bucket not found")], 400],
    ["no right", [() => new Response("no", { status: 403 })], 403],
  ] as const)(
    "Given Storage no longer has the file, when it reads bytes, then it is refused with status 404; any other refusal keeps its own (%s)",
    async (_case, [fileAnswer, signAnswer], status) => {
      const error = await failureOf(setup(fileAnswer, signAnswer).read());

      expect(error).toBeInstanceOf(StorageRefused);
      expect(error).toMatchObject({ status });
      expect(`${error.message} ${JSON.stringify(error)}`).not.toContain(LOGO_PATH);
    },
  );

  it("Given a file over 2 MB, when it reads bytes, then it stops reading and throws; no error names the link or path", async () => {
    let sent = 0;
    let parts = 0;
    /** `total` bytes in quarter megabytes; no length is told up front. */
    const fileOf = (total: number) => () =>
      new Response(
        new ReadableStream<Uint8Array>({
          pull(controller) {
            const size = Math.min(MB / 4, total - sent);
            if (size === 0) return controller.close();
            sent += size;
            parts += 1;
            controller.enqueue(new Uint8Array(size));
          },
        }),
      );
    const atLimit = await setup(fileOf(2 * MB)).read();
    sent = 0;
    parts = 0;

    const error = await failureOf(setup(fileOf(20 * MB)).read());

    expect(atLimit.byteLength).toBe(2 * MB);
    expect(parts).toBeLessThan(12);
    const shown = `${error.message} ${error.stack} ${JSON.stringify(error)} ${String(error.cause)}`;
    for (const part of [LOGO_PATH, BUSINESS, TOKEN, SUPABASE_URL, SECRET_KEY]) {
      expect(shown).not.toContain(part);
    }
  });
});

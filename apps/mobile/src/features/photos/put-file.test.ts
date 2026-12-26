// Spec: agent-os/specs/2026-12-26-1140-upload-time-limits (B696), "Uploads": the PUT of a photo to
// Storage on a fake fetch.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { putFile } from "./put-file";

const LINK = "https://storage.example.invalid/upload/a";
/** 400 KB: 35 s and 50 s more. */
const PHOTO = new Uint8Array(400_000);
const LIMIT_MS = 85_000;

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const answerOf = (status: number, text: () => Promise<string> = async () => "") => ({
  ok: status < 300,
  status,
  text,
});

/** Starts the PUT; `end` is what it came to, null while it is on its way. */
function start(fetch: Parameters<typeof putFile>[0]) {
  const sent = { end: null as unknown };
  void putFile(fetch, LINK, PHOTO, "image/jpeg").then((end) => {
    sent.end = end;
  });
  return sent;
}

describe("a photo's upload (B696)", () => {
  it("Given a photo on the phone whose upload never ends, when its limit is over, then it is `unreachable`, so it waits for the next round, and the request is stopped", async () => {
    let signal: AbortSignal | undefined;
    const sent = start((_url, init) => {
      signal = init.signal;
      return new Promise(() => undefined);
    });

    await vi.advanceTimersByTimeAsync(LIMIT_MS - 1);
    expect(sent.end).toBeNull();
    expect(signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    expect(sent.end).toEqual({ kind: "unreachable" });
    expect(signal?.aborted).toBe(true);
  });

  it("Given a slow upload on the phone that ends just inside its limit, then it is `ok`", async () => {
    const fetch = vi.fn(
      () => new Promise<never>((done) => setTimeout(done, LIMIT_MS - 1, answerOf(200))),
    );
    const sent = start(fetch);

    await vi.advanceTimersByTimeAsync(LIMIT_MS);

    expect(sent.end).toEqual({ kind: "ok" });
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      LINK,
      expect.objectContaining({
        method: "PUT",
        headers: { "Content-Type": "image/jpeg" },
        body: PHOTO,
      }),
    );
  });

  it("Given a refusal from Storage whose body never comes, when the limit is over, then the upload ends too", async () => {
    const sent = start(async () => answerOf(400, () => new Promise(() => undefined)));

    await vi.advanceTimersByTimeAsync(LIMIT_MS);

    expect(sent.end).toEqual({ kind: "unreachable" });
  });

  it("Given Storage has the file already, or its answer can't be read, or there is no network, then the answer is as before (guard)", async () => {
    const taken = start(async () =>
      answerOf(400, async () => JSON.stringify({ statusCode: "409", error: "Duplicate" })),
    );
    const unread = start(async () =>
      answerOf(413, async () => {
        throw new TypeError("lost");
      }),
    );
    const offline = start(async () => {
      throw new TypeError("Network request failed");
    });

    await vi.advanceTimersByTimeAsync(0);

    expect(taken.end).toEqual({ kind: "already_there" });
    expect(unread.end).toEqual({ kind: "refused", status: 413 });
    expect(offline.end).toEqual({ kind: "unreachable" });
  });
});

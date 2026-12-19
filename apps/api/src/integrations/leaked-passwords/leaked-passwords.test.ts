// B132 (spec 2026-12-15-0510-login-without-sms, "Sign up"): the leaked check behind its port.
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  createFakeLeakedPasswords,
  createLeakedPasswords,
  createPwnedPasswords,
  LeakedPasswordLookupFailed,
} from "./index";

const sha1 = (text: string) => createHash("sha1").update(text).digest("hex").toUpperCase();

/** A fake range API: answers by prefix and keeps every url asked. No network. */
function fakeRange(answer: (prefix: string) => Response | Promise<Response>) {
  const urls: string[] = [];
  const headers: Headers[] = [];
  const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    urls.push(url);
    headers.push(new Headers(init?.headers));
    return answer(url.slice(url.lastIndexOf("/") + 1));
  }) as typeof globalThis.fetch;
  return { fetch, urls, headers };
}

describe("Pwned Passwords adapter (B132)", () => {
  it("Given a leaked password, when it is checked, then only the first 5 SHA-1 characters are sent and the suffix in the answer means leaked", async () => {
    const hash = sha1("password1234");
    const range = fakeRange(
      () => new Response(`0018A45C4D1DEF81644B54AB7F969B88D65:1\r\n${hash.slice(5)}:2470\r\n`),
    );

    const leaked = await createPwnedPasswords({ fetch: range.fetch }).isLeaked("password1234");

    expect(leaked).toBe(true);
    expect(range.urls).toEqual([`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`]);
    expect(range.urls.join()).not.toContain(hash.slice(5));
    expect(range.headers[0]?.get("add-padding")).toBe("true");
  });

  it("Given a password not in the answer, or only as a padding line with count 0, when it is checked, then it is not leaked", async () => {
    const hash = sha1("blue-van-keys-42");
    const range = fakeRange(
      () => new Response(`${hash.slice(5)}:0\r\nABCDEF0123456789ABCDEF0123456789ABC:3`),
    );

    expect(await createPwnedPasswords({ fetch: range.fetch }).isLeaked("blue-van-keys-42")).toBe(
      false,
    );
  });

  it("Given the range API fails or can't be reached, when a password is checked, then it throws so the caller fails closed, and the error holds no hash", async () => {
    const down = fakeRange(() => new Response("busy", { status: 503 }));
    const offline = fakeRange(() => {
      throw new TypeError("fetch failed");
    });
    const hash = sha1("blue-van-keys-42");

    const errors = await Promise.all(
      [down, offline].map((range) =>
        createPwnedPasswords({ fetch: range.fetch })
          .isLeaked("blue-van-keys-42")
          .then(
            () => null,
            (error: unknown) => error,
          ),
      ),
    );

    for (const error of errors) {
      expect(error).toBeInstanceOf(LeakedPasswordLookupFailed);
      expect(String((error as Error).message)).not.toContain(hash.slice(0, 5));
    }
  });
});

describe("Leaked passwords lookup error (B132 review)", () => {
  it("Given the range call times out, when the error is read, then it names TimeoutError and holds no hash", async () => {
    const hash = sha1("blue-van-keys-42");
    const slow = fakeRange(() => {
      throw new DOMException("The operation timed out.", "TimeoutError");
    });

    const error = await createPwnedPasswords({ fetch: slow.fetch })
      .isLeaked("blue-van-keys-42")
      .then(
        () => null,
        (failed: unknown) => failed,
      );

    expect(error).toBeInstanceOf(LeakedPasswordLookupFailed);
    expect((error as LeakedPasswordLookupFailed).reason).toBe("TimeoutError");
    expect((error as Error).message).toContain("TimeoutError");
    expect((error as Error).message).not.toContain(hash.slice(0, 5));
  });
});

describe("Leaked passwords fake and config (B132)", () => {
  it("Given the fake, when a known leaked and a strong password are checked, then only the leaked one is refused", async () => {
    const fake = createFakeLeakedPasswords();

    expect(await fake.isLeaked("password1234")).toBe(true);
    expect(await fake.isLeaked("blue-van-keys-42")).toBe(false);
    expect(fake.checked).toBe(2);
  });

  it("Given LEAKED_PASSWORDS_PROVIDER, when the adapter is picked, then fake gives the fake and pwnedpasswords calls the range API", async () => {
    const range = fakeRange(() => new Response(""));

    await createLeakedPasswords(
      { LEAKED_PASSWORDS_PROVIDER: "pwnedpasswords" },
      { fetch: range.fetch },
    ).isLeaked("blue-van-keys-42");
    const fake = createLeakedPasswords({ LEAKED_PASSWORDS_PROVIDER: "fake" });

    expect(range.urls).toHaveLength(1);
    expect(await fake.isLeaked("password1234")).toBe(true);
  });
});

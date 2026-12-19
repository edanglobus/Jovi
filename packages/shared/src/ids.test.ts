// Spec: agent-os/specs/2026-12-19-1030-uuidv7-ids (B184): new record ids are UUIDv7 (RFC 9562
// 5.7), made on the device or the API with one maker, so ids sort by the time they were made.
import { afterEach, describe, expect, it, vi } from "vitest";
import { isUuidV7, uuidv7 } from "./index";

const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Random bytes that are all one value, so a test can see they do not leak into the time. */
const filled = (value: number) => (n: number) => new Uint8Array(n).fill(value);

/** The first 48 bits (the first 12 hex digits) as a number of ms. */
const timeOf = (id: string) => Number.parseInt(id.replaceAll("-", "").slice(0, 12), 16);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("uuidv7", () => {
  it("Given any clock and random bytes, when an id is made, then it is a 36-character lowercase uuid whose version nibble is 7 and whose variant bits are 10", () => {
    const cases = [
      { now: () => 0, randomBytes: filled(0x00) },
      { now: () => 1766140200123, randomBytes: filled(0xff) },
      { now: () => 2 ** 48 - 1, randomBytes: filled(0xab) },
    ];

    const ids = cases.map((deps) => uuidv7(deps));

    for (const id of ids) {
      expect(id).toHaveLength(36);
      expect(id).toMatch(UUID_SHAPE);
      expect(id[14]).toBe("7");
      expect(Number.parseInt(id[19] ?? "", 16) >> 2).toBe(0b10);
    }
  });

  it("Given the clock reads 1766140200123 ms, when an id is made, then its first 48 bits are that number", () => {
    const deps = { now: () => 1766140200123, randomBytes: filled(0xff) };

    const id = uuidv7(deps);

    expect(timeOf(id)).toBe(1766140200123);
  });

  it("Given two ids made at 1000 ms and 1001 ms, when they are compared as strings, then the later one sorts after", () => {
    const earlier = uuidv7({ now: () => 1000, randomBytes: filled(0xff) });

    const later = uuidv7({ now: () => 1001, randomBytes: filled(0x00) });

    expect(later > earlier).toBe(true);
    expect([later, earlier].sort()).toEqual([earlier, later]);
  });

  it("Given 1000 ids made in the same ms with real random bytes, when they are counted, then all 1000 are different", () => {
    const now = () => 1766140200123;

    const ids = Array.from({ length: 1000 }, () => uuidv7({ now }));

    expect(new Set(ids).size).toBe(1000);
  });

  it("Given no random bytes are passed, when an id is made, then it uses `globalThis.crypto.getRandomValues`", () => {
    const getRandomValues = vi.spyOn(globalThis.crypto, "getRandomValues");

    const id = uuidv7({ now: () => 1000 });

    expect(getRandomValues).toHaveBeenCalled();
    expect(isUuidV7(id)).toBe(true);
  });

  it("Given no random bytes are passed and there is no global crypto, when an id is made, then it throws instead of using `Math.random`", () => {
    // A missing maker throws too, so make sure the throw comes from the maker itself.
    expect(uuidv7).toBeTypeOf("function");
    vi.stubGlobal("crypto", undefined);
    const random = vi.spyOn(Math, "random");

    const make = () => uuidv7({ now: () => 1000 });

    expect(make).toThrow();
    expect(random).not.toHaveBeenCalled();
  });
  it("Given random bytes that return fewer than 16 bytes, when an id is made, then it throws instead of making a bad id", () => {
    const short = (n: number) => new Uint8Array(Math.max(0, n - 1));

    const make = () => uuidv7({ now: () => 1000, randomBytes: short });

    expect(make).toThrow();
  });

  it("Given a clock that is not a whole number of ms in 0..2^48-1, when an id is made, then it throws", () => {
    const bad = [-1, 2 ** 48, 1.5, Number.NaN, Number.POSITIVE_INFINITY];

    for (const ms of bad) {
      const make = () => uuidv7({ now: () => ms, randomBytes: filled(0x00) });
      expect(make).toThrow();
    }
  });
});

describe("isUuidV7", () => {
  it("Given an id from `uuidv7`, when it is checked, then the answer is true", () => {
    const id = uuidv7();

    const answer = isUuidV7(id);

    expect(answer).toBe(true);
  });

  it("Given a v4 uuid, an empty string or a uuid with variant bits 11, when it is checked, then the answer is false", () => {
    const v4 = "3f2b8c4e-9a1d-4e6f-8b2a-5c7d9e0f1a2b";
    const variant11 = "0193b6a0-7c00-7000-c000-0000000000a1";

    const answers = [v4, "", variant11].map(isUuidV7);

    expect(answers).toEqual([false, false, false]);
  });
});

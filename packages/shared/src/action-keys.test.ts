// Spec: agent-os/specs/2026-12-24-0643-phone-estimates, "Shared rules": one Idempotency-Key per action and
// body, for both apps. The web's `useActionKeys` is a thin hook over it.
import { describe, expect, it, vi } from "vitest";
import { actionKeys } from "./index";

function setUp() {
  let made = 0;
  const keys = actionKeys(() => {
    made += 1;
    return `key-${made}`;
  });
  const lost = vi.fn(async (_key: string): Promise<string> => {
    throw new Error("no answer");
  });
  const answered = vi.fn(async (_key: string) => "saved");
  return { keys, lost, answered };
}
const create = (note: string) => ["create", { note, lines: [] }];

describe("one key per action and body (B485)", () => {
  it("Given `actionKeys`, when the same action and body is tried again, then the key is the same", async () => {
    const { keys, lost, answered } = setUp();

    await expect(keys.withKey(create("a"), lost)).rejects.toThrow("no answer");
    const answer = await keys.withKey(create("a"), answered);

    expect(answer).toBe("saved");
    expect(lost).toHaveBeenCalledWith("key-1");
    expect(answered).toHaveBeenCalledWith("key-1");
  });

  it("Given `actionKeys`, when it had an answer, or another body is tried, then the key is a new one", async () => {
    const { keys, lost, answered } = setUp();

    await expect(keys.withKey(create("a"), lost)).rejects.toThrow();
    await keys.withKey(create("b"), answered);
    await keys.withKey(create("b"), answered);

    expect(lost.mock.calls).toEqual([["key-1"]]);
    expect(answered.mock.calls).toEqual([["key-2"], ["key-3"]]);
  });

  it("Given an action that never got an answer, when `has` is asked, then it knows that one only, until it is answered", async () => {
    const { keys, lost, answered } = setUp();
    const before = keys.has(create("a"));

    await expect(keys.withKey(create("a"), lost)).rejects.toThrow();
    const after = [keys.has(create("a")), keys.has(create("b"))];
    await keys.withKey(create("a"), answered);

    expect(before).toBe(false);
    expect(after).toEqual([true, false]);
    expect(keys.has(create("a"))).toBe(false);
  });

  it("Given an answer that is a value and never throws (B698), when `keyFor` is asked again, then the key stays until `done` with that action", () => {
    const { keys } = setUp();

    const first = keys.keyFor(create("a"));
    keys.done(create("b"));
    const again = keys.keyFor(create("a"));
    keys.done(create("a"));

    expect([first, again, keys.keyFor(create("a"))]).toEqual(["key-1", "key-1", "key-2"]);
  });
});

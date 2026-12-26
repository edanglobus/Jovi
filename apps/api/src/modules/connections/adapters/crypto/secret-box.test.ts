import { describe, expect, it } from "vitest";
import type { SecretOwner } from "../../domain/secret";
import { createSecretBox } from "./secret-box";

const owner: SecretOwner = {
  businessId: "b1",
  userId: null,
  provider: "made_up",
  vendorAccountId: "acct-1",
};
const secret = { access: "token-abc", renewal: "renew-abc" };
const old = `k1:${"a".repeat(40)}`;
const next = `k2:${"b".repeat(40)}`;

describe("the secret box", () => {
  it("opens what it sealed, and the sealed value is not readable", () => {
    const box = createSecretBox(old);
    const sealed = box.seal(owner, secret);
    expect(sealed).toMatch(/^v1\.k1\./);
    expect(Buffer.from(sealed.split(".")[2] ?? "", "base64url").toString("latin1")).not.toContain(
      "token-abc",
    );
    expect(box.open(owner, sealed)).toEqual({ secret, oldKey: false });
  });

  it.each([
    ["business", { businessId: "b2" }],
    ["person", { userId: "u1" }],
    ["app", { provider: "other" }],
    ["account", { vendorAccountId: "acct-2" }],
  ])(
    "Given a sealed secret, when it is copied to another %s, then it does not open",
    (_, change) => {
      const box = createSecretBox(old);
      expect(box.open({ ...owner, ...change }, box.seal(owner, secret))).toBeNull();
    },
  );

  it("Given a new first key, when an old value is opened, then it opens and says so", () => {
    const sealed = createSecretBox(old).seal(owner, secret);
    const box = createSecretBox(`${next},${old}`);
    expect(box.open(owner, sealed)).toEqual({ secret, oldKey: true });
    expect(box.seal(owner, secret)).toMatch(/^v1\.k2\./);
    expect(createSecretBox(next).open(owner, sealed)).toBeNull();
  });

  it("a changed or broken value does not open", () => {
    const box = createSecretBox(old);
    const sealed = box.seal(owner, secret);
    const middle = Math.floor(sealed.length / 2);
    const changed =
      sealed.slice(0, middle) + (sealed[middle] === "A" ? "B" : "A") + sealed.slice(middle + 1);
    for (const value of [changed, "", "v1.k1.", "v1.k1.AAAA", sealed.replace("v1", "v2")]) {
      expect(box.open(owner, value)).toBeNull();
    }
  });
});

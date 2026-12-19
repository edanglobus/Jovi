import { describe, expect, it } from "vitest";
import { en } from "./en";
import { t } from "./index";

describe("web text", () => {
  it("Given the web's English text, then every key has a non-empty word", () => {
    for (const [key, word] of Object.entries(en)) expect(word, key).not.toBe("");
  });

  it("Given a key, when t is called, then the English text comes back; a wrong key fails typecheck", () => {
    expect(t("app.name")).toBe(en["app.name"]);
    // @ts-expect-error a key that is not in en.ts fails typecheck
    expect(t("app.nope")).toBe("app.nope");
  });
});

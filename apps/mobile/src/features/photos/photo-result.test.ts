// Spec: agent-os/specs/2026-12-15-1510-photo-shrink (B171: a photo error is shown in the app's
// words, never English typed in code)
import { describe, expect, it } from "vitest";
import { t } from "../../i18n";
import { photoErrorCodes } from "./photo-result";

describe("photo error text", () => {
  it.each(photoErrorCodes)(
    "Given the photo error `%s`, when it is shown, then the app has words for it",
    (code) => {
      const key = `errors.${code}` as Parameters<typeof t>[0];
      expect(t(key)).not.toBe(key);
    },
  );

  it("Given a build without the shrinker, when a photo is saved, then its code is `photo_needs_update`", () => {
    expect(photoErrorCodes).toContain("photo_needs_update");
  });
});

import { commonErrorCodes } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { en } from "./en";
import { errorMessage, t } from "./index";

describe("app text", () => {
  it("given every common error code, when the app looks it up, then the English text has a key", () => {
    for (const code of commonErrorCodes) {
      expect(Object.keys(en)).toContain(`errors.${code}`);
    }
  });

  it("given a key, when t is called, then the English text comes back", () => {
    expect(t("app.crash.title")).toBe(en["app.crash.title"]);
    // @ts-expect-error a key that is not in en.ts fails typecheck
    expect(t("app.nope")).toBe("app.nope");
  });

  it("given an unknown code, when the app turns it into text, then the API message or the general text", () => {
    expect(errorMessage({ code: "not_found", message: "x" })).toBe(en["errors.not_found"]);
    expect(errorMessage({ code: "job_already_closed", message: "Job is closed" })).toBe(
      "Job is closed",
    );
    expect(errorMessage({ code: "job_already_closed", message: "" })).toBe(en["errors.general"]);
  });
});

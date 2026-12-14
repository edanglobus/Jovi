import { describe, expect, it } from "vitest";
import { errorText } from "./error-text";
import { createTranslator } from "./translator";

const en = {
  "jobs.close.title": "Close job",
  "jobs.greeting": "Hi {name}, {count} new",
  "jobs.open": { one: "{count} open job", other: "{count} open jobs" },
  "errors.general": "Something went wrong",
  "errors.not_found": "We couldn't find that",
} as const;

describe("translator", () => {
  const t = createTranslator({ locale: "en-US", texts: en });

  it("given a key in the English text, when t is called, then the English text comes back", () => {
    expect(t("jobs.close.title")).toBe("Close job");
  });

  it("given a text with {name}, when t gets the param, then it is filled in and a missing one stays visible", () => {
    expect(t("jobs.greeting", { name: "Dana", count: 2 })).toBe("Hi Dana, 2 new");
    expect(t("jobs.greeting", { count: 2 })).toBe("Hi {name}, 2 new");
  });

  it("given one and other forms, when t gets count 1 and 3, then it picks the locale's plural form", () => {
    expect(t("jobs.open", { count: 1 })).toBe("1 open job");
    expect(t("jobs.open", { count: 3 })).toBe("3 open jobs");
    expect(t("jobs.open")).toBe("{count} open jobs");
  });

  it("given a second locale that lacks a key, when t is called, then the English text comes back", () => {
    const he = createTranslator({
      locale: "he-IL",
      texts: { "jobs.close.title": "סגירת עבודה" },
      fallback: en,
    });
    expect(he("jobs.close.title")).toBe("סגירת עבודה");
    expect(he("jobs.open", { count: 2 })).toBe("2 open jobs");
  });
});

describe("errorText", () => {
  const t = createTranslator({ locale: "en-US", texts: en });

  it("given a known error code, when turned into text, then the app's text is used", () => {
    expect(errorText(t, { code: "not_found", message: "Job not found" })).toBe(
      "We couldn't find that",
    );
  });

  it("given an unknown code, when turned into text, then the API message, else the general text", () => {
    expect(errorText(t, { code: "job_already_closed", message: "Job is closed" })).toBe(
      "Job is closed",
    );
    expect(errorText(t, { code: "job_already_closed", message: "" })).toBe("Something went wrong");
  });
});

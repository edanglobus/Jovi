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

// Spec: agent-os/specs/2026-12-22-2345-phone-intl
describe("plural forms without Intl.PluralRules (Hermes has none)", () => {
  const texts = { days: { one: "one", two: "two", other: "other" } };

  it.each([
    ["en-US", 0, "other"],
    ["en-US", 1, "one"],
    ["en-US", -1, "one"],
    ["en-US", 1.5, "other"],
    ["en-US", 2, "other"],
    ["he-IL", 0, "other"],
    ["he-IL", 0.5, "one"],
    ["he-IL", 1, "one"],
    ["he-IL", 2, "two"],
    ["he-IL", 2.5, "other"],
    ["he-IL", 20, "other"],
  ])(
    "given %s and the count %d, when a text is asked, then its form is %s",
    (locale, count, form) => {
      expect(createTranslator({ locale, texts })("days", { count })).toBe(form);
      expect(new Intl.PluralRules(locale).select(count)).toBe(form);
    },
  );

  it("given a language with no plural rule, when a translator is made, then it throws and names the language", () => {
    expect(() => createTranslator({ locale: "ar", texts })).toThrow('No plural rule for "ar"');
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

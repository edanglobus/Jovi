import { describe, expect, it } from "vitest";
import { appLocaleSchema, appLocales, DEFAULT_LOCALE, textDirection } from "./locales";

describe("locales", () => {
  it("given the app locales, when read, then en-US is the only one and each has a direction", () => {
    expect(appLocales).toEqual(["en-US"]);
    expect(DEFAULT_LOCALE).toBe("en-US");
    expect(appLocaleSchema.safeParse("en-US").success).toBe(true);
    expect(appLocaleSchema.safeParse("he-IL").success).toBe(false);
    expect(textDirection("en-US")).toBe("ltr");
    expect(textDirection("he-IL")).toBe("rtl");
    expect(textDirection("ar")).toBe("rtl");
  });
});

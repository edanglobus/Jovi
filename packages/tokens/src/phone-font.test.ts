// Spec: agent-os/specs/2026-12-24-0142-system-font (B365). React Native takes one family, not a
// list. Metro picks phone-font.ios.ts on an iPhone; everything else reads phone-font.ts.
import { afterEach, describe, expect, it, vi } from "vitest";
import { legacy, tokens } from "./index";

/** The styles as a phone gets them when Metro picks a font file that says `family`. */
async function stylesWith(family: string) {
  vi.resetModules();
  vi.doMock("./phone-font", () => ({ phoneFont: family }));
  const door = await import("./index");
  return { ...door.tokens.text, ...door.legacy.textStyles };
}

afterEach(() => {
  vi.doUnmock("./phone-font");
  vi.resetModules();
});

describe("the phone's font", () => {
  it('Given phone-font.ts and phone-font.ios.ts, then the first is "Inter" and the iOS one is "system-ui"', async () => {
    const other = await import("./phone-font");
    const ios = await import("./phone-font.ios");

    expect(other.phoneFont).toBe("Inter");
    expect(ios.phoneFont).toBe("system-ui");
  });

  it("Given tokens.text and textStyles, then every style has the family of phone-font.ts, one name and never a list", async () => {
    const styles = Object.entries(await stylesWith("Probe Font"));

    expect(styles.length).toBeGreaterThan(15);
    for (const [name, style] of styles) expect(style.fontFamily, name).toBe("Probe Font");
    for (const style of [...Object.values(tokens.text), ...Object.values(legacy.textStyles)]) {
      expect(style.fontFamily).toBe("Inter");
    }
  });

  it('Given tokens.text and textStyles, then every style keeps its size, weight, line height and letter spacing; numberXl and numberL keep fontVariant: ["tabular-nums"]', () => {
    const looks = Object.fromEntries(
      Object.entries(tokens.text).map(([name, style]) => [
        name,
        [
          style.fontSize,
          style.fontWeight,
          style.lineHeight,
          "letterSpacing" in style ? style.letterSpacing : undefined,
        ],
      ]),
    );

    // The sizes of textStyles are pinned in packages/shared/src/tokens.test.ts.
    expect(looks).toEqual({
      display: [36, "600", 44, -0.72],
      heading1: [30, "600", 38, -0.6],
      heading2: [24, "600", 32, -0.36],
      title: [18, "600", 28, undefined],
      body: [16, "400", 24, undefined],
      bodySmall: [14, "400", 20, undefined],
      label: [14, "600", 20, undefined],
      caption: [12, "500", 18, undefined],
      largeTitle: [34, "700", 41, -0.68],
    });
    expect(legacy.textStyles.numberXl.fontVariant).toEqual(["tabular-nums"]);
    expect(legacy.textStyles.numberL.fontVariant).toEqual(["tabular-nums"]);
  });
});

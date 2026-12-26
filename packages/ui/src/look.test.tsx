// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Look, B674): the colors follow the look at
// once, in what a hook gives and in the variables the classes read.
import { colorsFor, tokens } from "@jovi/tokens";
import { renderToStaticMarkup } from "react-dom/server";
import { Appearance } from "react-native";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setVariables } from "../testing/uniwind.fake";

const device = vi.hoisted(() => ({
  isDark: false,
  told: [] as string[],
  listener: undefined as (() => void) | undefined,
}));
Object.assign(Appearance, {
  getColorScheme: () => (device.isDark ? "dark" : "light"),
  setColorScheme: (scheme: string) => device.told.push(scheme),
  addChangeListener: (listener: () => void) => {
    device.listener = listener;
    return { remove: () => undefined };
  },
});

const { cssVariables, showLook, themed, useColors, useLook } = await import("./look");

const turnDevice = (isDark: boolean) => {
  device.isDark = isDark;
  device.listener?.();
};
function Reader({ read, give }: { read: () => unknown; give: (value: unknown) => void }) {
  give(read());
  return null;
}
/** What a component reads now. */
function read<T>(hook: () => T): T {
  const given: unknown[] = [];
  renderToStaticMarkup(<Reader read={hook} give={(value) => given.push(value)} />);
  return given[0] as T;
}

beforeEach(() => {
  device.isDark = false;
  showLook({ look: "light", background: "clean" });
  device.told = [];
});

describe("the look on the phone (B674)", () => {
  it("Given nothing was shown yet, then the colors are Light and Clean", () => {
    expect(read(useColors)).toMatchObject(tokens.color.semantic);
    expect(read(useLook)).toBe("light");
  });

  it("Given Dark, then hooks and classes have the dark colors, and the phone's own parts are told", () => {
    showLook({ look: "dark", background: "clean" });

    expect(read(useColors)).toMatchObject(colorsFor("dark", "clean"));
    expect(read(useLook)).toBe("dark");
    expect(setVariables.light?.["--color-bg-page"]).toBe(colorsFor("dark", "clean").bg.page);
    expect(setVariables.dark).toEqual(setVariables.light);
    expect(device.told).toEqual(["dark"]);
  });

  it("Given Same as phone, when the phone turns dark and light, then the app follows", () => {
    showLook({ look: "device", background: "clean" });
    const before = read(useLook);

    turnDevice(true);
    const dark = read(useLook);
    turnDevice(false);

    expect([before, dark, read(useLook)]).toEqual(["light", "dark", "light"]);
    expect(device.told).toEqual(["auto"]);
  });

  it("Given Light, when the phone turns dark, then the app stays light", () => {
    turnDevice(true);

    expect(read(useLook)).toBe("light");
  });

  it("Given Sand, then only its colors change", () => {
    showLook({ look: "light", background: "sand" });

    expect(read(useColors)).toMatchObject(colorsFor("light", "sand"));
    expect(device.told).toEqual([]);
  });

  it("Given styles made of colors, then they follow the look and are made once for each", () => {
    const make = vi.fn((colors: ReturnType<typeof useColors>) => ({ color: colors.text.primary }));
    const useStyles = themed(make);

    const light = [read(useStyles), read(useStyles)];
    showLook({ look: "dark", background: "clean" });
    const dark = read(useStyles);

    expect(light[0]).toBe(light[1]);
    expect(dark.color).toBe(colorsFor("dark", "clean").text.primary);
    expect(make).toHaveBeenCalledTimes(2);
  });

  it("Given the variables, then their names are the stylesheet's", async () => {
    const { readFileSync } = await import("node:fs");
    const css = readFileSync(new URL("../../tokens/src/looks.css", import.meta.url), "utf8");
    const light = css.slice(0, css.indexOf("}"));
    const inCss = [...light.matchAll(/^\s*(--color-[\w-]+):/gm)].map(([, name]) => name);

    const made = Object.keys(cssVariables(colorsFor("light", "clean")));

    expect(made.filter((name) => !inCss.includes(name))).toEqual(["--color-bg-top"]);
    expect(inCss.filter((name) => !made.includes(name ?? ""))).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-26-1630-phone-owner-job-v4 (B643): the card it replaces was one stop.
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { leave, open, start } from "../../../test/screen.fake";
import { en } from "../../i18n/en";
import { ReadNote } from "./components/ReadNote";

const look = vi.hoisted(() => ({ isNew: false }));
vi.mock("../appearance", () => ({ useIsNewLook: () => look.isNew }));
vi.mock("../brand", async () => (await import("../../../test/screen.fake")).brand());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());

beforeEach(() => {
  look.isNew = false;
  return start("2026-12-26T16:00:00.000Z");
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

it("Given two lines and a button, then a screen reader stops once for both lines and reads both out", async () => {
  const retry = { label: "Try again", onPress: () => undefined };
  const page = await open(() =>
    jsx(ReadNote, { text: "It couldn't load", line: "Nothing was changed.", isError: true, retry }),
  );

  const stops = page.all().filter(({ props }) => props.accessible === true);
  const lines = stops[0]?.kids.map((kid) => typeof kid !== "string" && [kid.type, kid.kids]);

  expect(stops).toHaveLength(1);
  expect(lines).toEqual([
    ["FormNote", ["It couldn't load"]],
    ["FormNote", ["Nothing was changed."]],
  ]);
  expect(page.parts("FormNote")).toEqual([
    expect.objectContaining({ announce: true, tone: "error" }),
    expect.objectContaining({ announce: true }),
  ]);
  expect(page.canPress("Try again")).toBe(true);
});

it("Given the new look, when a page still reads, then it shows the shape of its rows, with the words for a screen reader", async () => {
  look.isNew = true;
  const page = await open(() => jsx(ReadNote, { text: "Loading the job…" }));

  const named = page.all().find(({ props }) => props["aria-label"] === "Loading the job…");
  expect(named?.props["aria-busy"]).toBe(true);
  expect(page.parts("LoadingRows")).toHaveLength(1);
  expect(page.parts("FormNote")).toHaveLength(0);
});

it("Given the words of the app, then each line that says something loads ends with three dots", () => {
  const loading = Object.entries(en).filter(([key]) => /\.loading$/.test(key));
  expect(loading.length).toBeGreaterThan(20);
  for (const [key, words] of loading) expect(words, key).toMatch(/…$/);
});

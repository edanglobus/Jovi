// Spec: agent-os/specs/2026-12-26-1630-phone-owner-job-v4 (B643): the card it replaces was one stop.
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { leave, open, start } from "../../../test/screen.fake";
import { ReadNote } from "./components/ReadNote";

vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("../brand", async () => (await import("../../../test/screen.fake")).brand());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());

beforeEach(() => start("2026-12-26T16:00:00.000Z"));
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

import { describe, expect, it } from "vitest";
import { initialsOf } from "./initials";

// Spec: agent-os/specs/2026-12-27-2359-joining-and-customer-mail
describe("initials", () => {
  it.each([
    ["Dana Rosen", "DR"],
    ["  bright home services ", "BH"],
    ["Keys", "K"],
    ["Hale & Sons", "HS"],
    ["24 Hour Locks", "2H"],
    ["משה כהן", "מכ"],
    ["", ""],
    ["&", "&"],
  ])('Given "%s", then "%s"', (name, letters) => {
    expect(initialsOf(name)).toBe(letters);
  });
});

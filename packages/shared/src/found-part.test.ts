// Spec: agent-os/specs/2026-12-28-1400-servlex-look, "New job on the phone" (B907): the typed part in blue.
import { describe, expect, it } from "vitest";
import { foundPart } from "./found-part";

const partOf = (text: string, typed: string) => {
  const part = foundPart(text, typed);
  return part && text.slice(part.start, part.end);
};

describe("the typed part of what was found", () => {
  it("Given letters, then the start of a word wins over the middle of one", () => {
    expect(partOf("Holly Green", "gr")).toBe("Gr");
    expect(foundPart("Ingrid Green", "gr")?.start).toBe(7);
    expect(partOf("Ingrid", "gr")).toBe("gr");
  });

  it("Given digits with or without dashes, then they are found in a number", () => {
    expect(partOf("202-555-0342", "2025550")).toBe("202-555-0");
    expect(partOf("202-555-0342", "202-555-03")).toBe("202-555-03");
  });

  it("Given nothing typed, or what is not there, then no part", () => {
    expect(foundPart("Holly Green", " ")).toBeNull();
    expect(foundPart("Holly Green", "zz")).toBeNull();
  });
});

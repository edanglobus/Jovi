// Spec: agent-os/specs/2026-12-23-1432-job-text-and-address-rules (B524)
import { describe, expect, it } from "vitest";
import { oneLine } from "./index";

describe("oneLine", () => {
  it("Given a text with a tab or line break inside, when it is made one line, then each run of control characters is one space", () => {
    const typed = [
      "Maria\tLopez",
      "412 7th Ave\r\nBrooklyn",
      "Honda\n\t\nCivic",
      "Car\u0000la\u009fR",
    ];

    const lines = typed.map(oneLine);

    expect(lines).toEqual(["Maria Lopez", "412 7th Ave Brooklyn", "Honda Civic", "Car la R"]);
  });

  it("Given control characters or spaces at the ends, when it is made one line, then they are gone", () => {
    const typed = ["\tMaria\r\n", "\u0000 Maria \u007f", "\t\n"];

    const lines = typed.map(oneLine);

    expect(lines).toEqual(["Maria", "Maria", ""]);
  });

  it("Given half an emoji left by a cut text, when it is made one line, then the half is gone", () => {
    const typed = ["Dana \ud83d", "Dana \ude00 Levi", "Dana 😀"];

    const lines = typed.map(oneLine);

    expect(lines).toEqual(["Dana", "Dana   Levi", "Dana 😀"]);
  });

  it('Given letters of other languages, emoji and "·", when it is made one line, then nothing changes', () => {
    const typed = "José Иван דנה 王芳 👩‍🔧 · 4B";

    const line = oneLine(typed);

    expect(line).toBe(typed);
  });
});

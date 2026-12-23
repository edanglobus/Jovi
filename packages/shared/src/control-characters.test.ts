// Spec: agent-os/specs/2026-12-23-1432-job-text-and-address-rules (B524)
import { describe, expect, it } from "vitest";
import { cleanLines, oneLine } from "./index";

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

describe("cleanLines", () => {
  it("Given invisible control characters or half an emoji inside a longer text, when it is cleaned, then each run is one space", () => {
    const typed = ["Gate\u0000\u000742", "Dana \ud83d", "Back\u009fdoor", "\u0000"];

    const cleaned = typed.map(cleanLines);

    expect(cleaned).toEqual(["Gate 42", "Dana", "Back door", ""]);
  });

  it("Given tabs, line breaks and a whole emoji, when it is cleaned, then they stay and every line break is \\n", () => {
    const typed = "Gate\t42\r\nDog 😀\rBack\n\ndoor";

    const cleaned = cleanLines(typed);

    expect(cleaned).toBe("Gate\t42\nDog 😀\nBack\n\ndoor");
  });
});

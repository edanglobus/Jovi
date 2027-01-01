// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B957), picture 09
import type { Calendar } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { hourSheetLine, whoIsFree } from "./hour-words";

const calendar = (names: string[]) =>
  ({ techs: names.map((name) => ({ id: name, name })) }) as Calendar;

describe("when does it start", () => {
  it("says who is free at an hour", () => {
    const said = (free: string[] | undefined, isEveryone = false) =>
      whoIsFree({ free, isEveryone }, 4);

    expect(said(["Mike", "Dana"])).toEqual({ line: "Mike, Dana" });
    expect(said(["Mike", "Dana", "Chris"])).toEqual({ line: "3 free" });
    expect(said(["Mike", "Dana", "Chris", "Sam"], true)).toEqual({ line: "Everyone" });
    expect(said([])).toEqual({ line: "Nobody free", isWarning: true });
    expect(said(undefined)).toEqual({ line: " " });
  });

  it("has no names for an owner who works alone", () => {
    expect(whoIsFree({ free: ["Sam"], isEveryone: false }, 1)).toEqual({ line: "Free" });
    expect(whoIsFree({ free: [], isEveryone: false }, 1)).toEqual({
      line: "Busy",
      isWarning: true,
    });
    expect(hourSheetLine("2027-01-05", calendar(["Sam"]))).toBe("Tuesday, January 5");
  });

  it("says the day and what the names are", () => {
    expect(hourSheetLine("2027-01-05", calendar(["Sam", "Mike"]))).toBe(
      "Tuesday, January 5. The names are who is free.",
    );
  });
});

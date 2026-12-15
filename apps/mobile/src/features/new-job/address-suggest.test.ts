// Spec: agent-os/specs/2026-12-15-0156-address-autocomplete (App, new job address field)
import { describe, expect, it } from "vitest";
import { addressRows } from "./address-suggest";

const suggestion = (placeId: string, mainText: string, secondaryText: string | null = null) => ({
  placeId,
  mainText,
  secondaryText,
});

describe("address rows", () => {
  it('Given a known customer with a last address, when the address field shows suggestions, then the last address is the first row marked "Used on her last job"', () => {
    const rows = addressRows({
      typed: "9 Oak",
      lastAddress: "9 Oak Ave, Austin, TX",
      suggestions: [suggestion("p1", "9 Oakwood Dr", "Austin, TX")],
    });

    expect(rows[0]).toEqual({ kind: "past", text: "9 Oak Ave, Austin, TX" });
    expect(rows[1]).toMatchObject({ kind: "suggestion", placeId: "p1" });
  });

  it("Given a suggestion with the same text as the last address, when rows are built, then it shows once, as the past row", () => {
    const rows = addressRows({
      typed: "9 Oak",
      lastAddress: "9 Oak Ave, Austin, TX",
      suggestions: [suggestion("p1", "9 Oak Ave", "Austin, TX")],
    });

    expect(rows).toEqual([{ kind: "past", text: "9 Oak Ave, Austin, TX" }]);
  });

  it("Given fewer than 3 typed characters, when rows are built, then no suggestion is asked and only the past row can show", () => {
    const rows = addressRows({
      typed: "9 ",
      lastAddress: "9 Oak Ave, Austin, TX",
      suggestions: [suggestion("p1", "9 Oakwood Dr")],
    });

    expect(rows).toEqual([{ kind: "past", text: "9 Oak Ave, Austin, TX" }]);
  });

  it("Given more than 5 suggestions, when rows are built, then at most 5 suggestion rows show", () => {
    const many = Array.from({ length: 8 }, (_, i) => suggestion(`p${i}`, `${i} Elm St`));

    const rows = addressRows({ typed: "Elm", lastAddress: null, suggestions: many });

    expect(rows).toHaveLength(5);
  });
});

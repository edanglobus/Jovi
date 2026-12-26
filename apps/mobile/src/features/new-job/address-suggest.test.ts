// Spec: agent-os/specs/2026-12-15-0156-address-autocomplete (App, new job address field)
import { describe, expect, it } from "vitest";
import { addressRows, propertyRows } from "./address-suggest";

const suggestion = (placeId: string, mainText: string, secondaryText: string | null = null) => ({
  placeId,
  mainText,
  secondaryText,
});

describe("address rows", () => {
  it('Given a known customer with a last address, when the address field shows suggestions, then the last address is the first row marked "Same as last time"', () => {
    const rows = addressRows({
      typed: "9 Oak",
      lastAddress: "9 Oak Ave, Austin, TX",
      properties: [],
      suggestions: [suggestion("p1", "9 Oakwood Dr", "Austin, TX")],
    });

    expect(rows[0]).toEqual({ kind: "past", text: "9 Oak Ave, Austin, TX" });
    expect(rows[1]).toMatchObject({ kind: "suggestion", placeId: "p1" });
  });

  it("Given a suggestion with the same text as the last address, when rows are built, then it shows once, as the past row", () => {
    const rows = addressRows({
      typed: "9 Oak",
      lastAddress: "9 Oak Ave, Austin, TX",
      properties: [],
      suggestions: [suggestion("p1", "9 Oak Ave", "Austin, TX")],
    });

    expect(rows).toEqual([{ kind: "past", text: "9 Oak Ave, Austin, TX" }]);
  });

  it("Given fewer than 3 typed characters, when rows are built, then no suggestion is asked and only the past row can show", () => {
    const rows = addressRows({
      typed: "9 ",
      lastAddress: "9 Oak Ave, Austin, TX",
      properties: [],
      suggestions: [suggestion("p1", "9 Oakwood Dr")],
    });

    expect(rows).toEqual([{ kind: "past", text: "9 Oak Ave, Austin, TX" }]);
  });

  it("Given more than 5 suggestions, when rows are built, then at most 5 suggestion rows show", () => {
    const many = Array.from({ length: 8 }, (_, i) => suggestion(`p${i}`, `${i} Elm St`));

    const rows = addressRows({
      typed: "Elm",
      lastAddress: null,
      properties: [],
      suggestions: many,
    });

    expect(rows).toHaveLength(5);
  });

  it("Given the customer's properties and nothing typed, then each can be picked, and picking one of two at the same address is clear (B620)", () => {
    const address = "12 Oak St, Austin, TX";

    const rows = propertyRows([
      { label: "Unit 1", address },
      { label: "Unit 2", address },
    ]);

    expect(rows).toEqual([
      { kind: "property", text: address, label: "Unit 1" },
      { kind: "property", text: address, label: "Unit 2" },
    ]);
  });

  // Spec: agent-os/specs/2026-12-25-2300-clients-companies-properties (B620)
  it("Given the customer's properties, then they show after the last address, once each, before the suggestions", () => {
    const rows = addressRows({
      typed: "Oak",
      lastAddress: "9 Oak Ave, Austin, TX",
      properties: [
        { label: "Main office", address: "9 Oak Ave, Austin, TX" },
        { label: "Building B", address: "12 Oak St, Austin, TX" },
      ],
      suggestions: [suggestion("p1", "12 Oak St", "Austin, TX"), suggestion("p2", "14 Oak St")],
    });

    expect(rows).toEqual([
      { kind: "past", text: "9 Oak Ave, Austin, TX" },
      { kind: "property", text: "12 Oak St, Austin, TX", label: "Building B" },
      { kind: "suggestion", ...suggestion("p2", "14 Oak St") },
    ]);
  });
});

// Spec: agent-os/specs/2026-12-24-0911-odd-characters-last (B595).
describe("odd characters in the address rows (B595)", () => {
  it("Given a business or address search with an odd character, when it is asked, then the text sent is clean; under 3 characters once clean, an emoji counting as one, nothing is asked", () => {
    const suggestions = [suggestion("p1", "9 Oakwood Dr")];

    const rows = ["a😀", "9\u0007\u0001"].map((typed) =>
      addressRows({ typed, lastAddress: null, properties: [], suggestions }),
    );

    expect(rows).toEqual([[], []]);
  });
});

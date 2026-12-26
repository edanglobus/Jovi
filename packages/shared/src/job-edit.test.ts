// Spec: agent-os/specs/2026-12-26-0300-edit-whole-job (B628)
import { describe, expect, it } from "vitest";
import { jobEditExtraChanges, jobEditExtraProblems, jobEditExtras } from "./job-edit";

const job = {
  leadSource: "yelp" as const,
  urgent: false,
  quotedPriceCents: 13_050,
  customer: {
    id: "0193b6a0-7c00-7000-8000-0000000000d1",
    name: "Maria Lopez",
    phone: "+12145550142",
    address: "412 Elm St",
    notes: "Gate code 4",
  },
};
const extras = jobEditExtras(job);

describe("Edit job's address, price, notes and Urgent", () => {
  it("Given a job, then the form starts with what is saved, and nothing is sent", () => {
    expect(extras).toEqual({
      address: "412 Elm St",
      placeId: null,
      notes: "Gate code 4",
      price: "130.50",
      tax: "",
      urgent: false,
      leadSource: "yelp",
    });
    expect(jobEditExtraChanges(job, extras)).toEqual({});
    expect(jobEditExtras({ ...job, quotedPriceCents: 13_000 }).price).toBe("130");
  });

  it("Given a tax rate, then it shows as text; a typed one is sent, an emptied one is 0 (no tax), and text is refused (B719)", () => {
    const taxed = { ...job, taxBasisPoints: 825 };
    const typed = (tax: string) => jobEditExtraChanges(taxed, { ...jobEditExtras(taxed), tax });

    expect(jobEditExtras(taxed).tax).toBe("8.25%");
    expect(["8.25%", "5", "", "0"].map(typed)).toEqual([
      {},
      { taxBasisPoints: 500 },
      { taxBasisPoints: 0 },
      { taxBasisPoints: 0 },
    ]);
    expect(jobEditExtraProblems({ ...extras, tax: "101" })).toEqual({
      taxBasisPoints: "taxInvalid",
    });
  });

  it("Given one of them changes, then only that is sent; an emptied price or notes are cleared", () => {
    const sent = [
      { urgent: true },
      { leadSource: "google" as const },
      { leadSource: null },
      { price: "$1,200" },
      { price: " " },
      { notes: "Ring twice " },
      { notes: "" },
      { address: "9 Oak Ave", placeId: "place-9" },
      { address: "9 Oak Ave" },
      { address: "412 Elm St", placeId: "place-4" },
    ].map((parts) => jobEditExtraChanges(job, { ...extras, ...parts }));

    expect(sent).toEqual([
      { urgent: true },
      { leadSource: "google" },
      { leadSource: null },
      { quotedPriceCents: 120_000 },
      { quotedPriceCents: null },
      { notes: "Ring twice" },
      { notes: null },
      { address: "9 Oak Ave", placeId: "place-9" },
      { address: "9 Oak Ave" },
      { address: "412 Elm St", placeId: "place-4" },
    ]);
  });

  it("Given no address or a price that is not money, then each says so", () => {
    expect(jobEditExtraProblems(extras)).toEqual({});
    expect(jobEditExtraProblems({ ...extras, address: " ", price: "12,50" })).toEqual({
      address: "required",
      quotedPriceCents: "priceInvalid",
    });
  });

  it("Given the person may not see the customer, then no address or notes to edit, and none is sent", () => {
    const hidden = { ...job, customer: null };
    const mine = jobEditExtras(hidden);

    expect([mine.address, mine.notes]).toEqual([null, null]);
    expect(jobEditExtraProblems(mine)).toEqual({});
    expect(jobEditExtraChanges(hidden, { ...mine, urgent: true })).toEqual({ urgent: true });
  });
});

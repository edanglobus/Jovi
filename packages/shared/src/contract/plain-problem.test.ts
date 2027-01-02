import { describe, expect, it } from "vitest";
import { z } from "zod";
import { plainProblem } from "./plain-problem";

const said = (schema: z.ZodType, value: unknown) =>
  schema.safeParse(value, { error: plainProblem }).error?.issues[0]?.message;

describe("plainProblem", () => {
  it("Given an amount over the limit, then it says the most in dollars, not the code's words", () => {
    const job = z.object({ quotedPriceCents: z.int().max(10_000_000).nullable() });
    expect(said(job, { quotedPriceCents: 9_999_999_999_900 })).toBe("Use up to $100,000.");
  });

  it("Given a percent, a count or a text over the limit, then it says the most in its own unit", () => {
    expect(said(z.object({ taxBasisPoints: z.int().max(2500) }), { taxBasisPoints: 9000 })).toBe(
      "Use up to 25%.",
    );
    expect(said(z.object({ durationMinutes: z.int().max(1440) }), { durationMinutes: 9000 })).toBe(
      "Use up to 1,440.",
    );
    expect(said(z.object({ note: z.string().max(2000) }), { note: "a".repeat(2001) })).toBe(
      "Too long. Use up to 2,000 characters.",
    );
    expect(said(z.object({ tags: z.array(z.string()).max(2) }), { tags: ["a", "b", "c"] })).toBe(
      "Choose up to 2.",
    );
  });

  it("Given too little, then it says the least, or asks to fill it in", () => {
    expect(said(z.object({ amountCents: z.int().min(100) }), { amountCents: 1 })).toBe(
      "Use at least $1.",
    );
    expect(said(z.object({ name: z.string().min(1) }), { name: "" })).toBe("Fill this in.");
    expect(said(z.object({ name: z.string().min(3) }), { name: "a" })).toBe(
      "Too short. Use at least 3 characters.",
    );
  });

  it("Given an email or anything else that is wrong, then it says so in simple words", () => {
    expect(said(z.object({ email: z.email() }), { email: "a@" })).toBe(
      "Enter an email like name@example.com.",
    );
    expect(said(z.object({ at: z.iso.datetime() }), { at: "x" })).toBe("Check this.");
  });

  it("Given a schema with its own words, then those stay", () => {
    expect(said(z.string().max(2, "Two letters"), "abc")).toBe("Two letters");
  });
});

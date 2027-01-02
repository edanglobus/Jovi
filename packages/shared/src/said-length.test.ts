import { describe, expect, it } from "vitest";
import { saidLength } from "./said-length";

describe("the length that is said", () => {
  it("given the usual length of the job type, then nothing is said", () => {
    expect(saidLength(30, 30)).toBeNull();
  });

  it("given a length somebody set, shorter or longer, then it is said", () => {
    expect(saidLength(120, 30)).toBe(120);
    expect(saidLength(15, 30)).toBe(15);
  });

  it("given no usual length to compare with, then nothing is said", () => {
    expect(saidLength(60, undefined)).toBeNull();
  });
});

// Spec: agent-os/specs/2027-01-02-0900-opening-the-app (B1030)
import { expect, it } from "vitest";
import { titleLine } from "./title-line";

it("Given a page that loads, then its line has its place already, and an empty page has none", () => {
  expect(titleLine("2 jobs", true)).toBe("2 jobs");
  expect(titleLine(undefined, true)).toBe(" ");
  expect(titleLine(undefined, false)).toBeUndefined();
});

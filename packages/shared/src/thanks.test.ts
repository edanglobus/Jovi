// Spec: agent-os/specs/2026-12-27-1520-nice-work (B867)
import { expect, it } from "vitest";
import { ApiFailure, thanksChanged } from "./index";

it.each([
  ["already_thanked", true],
  ["not_thankable", true],
  ["not_found", true],
  ["service_unavailable", false],
])("Given a send refused with %s, then the page is out of date: %s", (code, changed) => {
  expect(thanksChanged(new ApiFailure(code))).toBe(changed);
});
it("Given no answer at all, then it can be tried again", () => {
  expect(thanksChanged(new TypeError("Network request failed"))).toBe(false);
});

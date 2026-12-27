// Spec: agent-os/specs/2026-12-25-2350-paid-features/b677.md, "Code rules".
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { integrationCosts } from "./integration-costs";

const folders = readdirSync(resolve(__dirname, "../../../integrations"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

describe("integration costs", () => {
  it("Given a folder in `integrations/` that is not listed as free or paid, when the tests run, then they fail", () => {
    const listed = Object.keys(integrationCosts).sort();

    expect(listed).toEqual(folders);
    expect(integrationCosts).toEqual({
      "auth-session": "free",
      email: "emails",
      "error-tracking": "free",
      "leaked-passwords": "free",
      maps: "address_search",
      pdf: "free",
      push: "free",
      sms: "texts",
      spreadsheet: "free",
      storage: "photos",
    });
  });
});

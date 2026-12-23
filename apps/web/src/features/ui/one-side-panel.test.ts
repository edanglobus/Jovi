// Spec: agent-os/specs/2026-12-23-1720-web-rest-in-side-panel (B470): The old Drawer.
import { readdirSync } from "node:fs";
import { expect, it } from "vitest";
import * as ui from ".";

it("Given the move is done, then the old Drawer file is gone and `features/ui` has no Drawer", () => {
  const files = readdirSync(new URL(".", import.meta.url));

  expect(files).not.toContain("Drawer.tsx");
  expect(Object.keys(ui)).not.toContain("Drawer");
});

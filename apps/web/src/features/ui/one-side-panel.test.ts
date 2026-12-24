// Spec: agent-os/specs/2026-12-23-1720-web-rest-in-side-panel (B470): The old Drawer.
import { readdirSync } from "node:fs";
import { expect, it } from "vitest";
import * as ui from ".";

it("Given the move is done, then the old Drawer file is gone and `features/ui` has no Drawer", () => {
  const files = readdirSync(new URL(".", import.meta.url));

  expect(files).not.toContain("Drawer.tsx");
  expect(Object.keys(ui)).not.toContain("Drawer");
});

// Spec: agent-os/specs/2026-12-24-0140-web-panel-checks (B549): the old parts.
it("Given the move is done, then `features/ui` has no `Dialog`, `OverPanel` or `drawer` file, and its door has none of them", () => {
  const files = readdirSync(new URL(".", import.meta.url));

  const oldFiles = files.filter((name) => /^(Dialog|OverPanel|drawer)\./.test(name));
  const oldNames = Object.keys(ui).filter((name) =>
    /^(Dialog|OverPanel|drawerKeyDown|tabTarget|FOCUSABLE)$/.test(name),
  );

  expect(oldFiles).toEqual([]);
  expect(oldNames).toEqual([]);
});

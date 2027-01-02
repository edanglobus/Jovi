// Spec: agent-os/specs/2027-01-02-0000-iphone-test-notes (B997): Settings has the person's own rows; the work is in More.
import { expect, it } from "vitest";
import { newMeRows } from "./me-links";

it("Given Settings in the new look, then the person's rows, each with its icon in a color, and what Look is now", () => {
  const rows = newMeRows("Dark");

  expect(rows.map(({ label }) => label)).toEqual([
    "Your account",
    "Notifications",
    "Look and clock",
    "Join a team",
    "Help",
  ]);
  expect(rows[2]).toMatchObject({ value: "Dark", href: "/appearance", iconColor: "waiting" });
});

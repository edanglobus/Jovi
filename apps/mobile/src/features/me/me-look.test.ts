// Spec: agent-os/specs/2026-12-28-1400-servlex-look ("Me and settings on the phone", B935): which rows Me has.
import { describe, expect, it } from "vitest";
import { newMeRows } from "./me-links";

const labels = (rows: { label: string }[]) => rows.map(({ label }) => label);

describe("Me in the new look", () => {
  it("Given an owner of one business who works too, then the work comes first, each with its icon in a color", () => {
    const team = { href: "/team/a", value: "3 techs" } as const;
    const { work, you } = newMeRows({ hasSchedule: true, hasCustomers: true, team }, "Dark");

    expect(labels(work)).toEqual(["My schedule", "Customers", "Team"]);
    expect(work[2]).toMatchObject({ value: "3 techs", href: "/team/a", iconColor: "arrived" });
    expect(labels(you)).toEqual(["Your account", "Notifications", "Look", "Join a team", "Help"]);
    expect(you[2]).toMatchObject({ value: "Dark" });
  });

  it("Given a person who may not see customers or a team, then those rows are not there", () => {
    const { work } = newMeRows({ hasSchedule: true, hasCustomers: false, team: null }, "Light");
    expect(labels(work)).toEqual(["My schedule"]);
  });
});

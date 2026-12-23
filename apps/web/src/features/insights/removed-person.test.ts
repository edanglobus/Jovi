// Spec: agent-os/specs/2026-12-19-1100-removed-person-label (B283, Web money and reports): Dani
// was erased in Key Pro; her report lines keep her tech id and the API answers her name as null.
// Her row on Insights: owner-insights.dom.test.tsx (B460).
import type { TechPay } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { techPayRows } from "./tech-pay";

const DANI = "0193b6a0-7c00-7000-8000-0000000000a3";

describe("Removed person on web reports", () => {
  it('Given Dani\'s tech pay line with a null name, when Olivia opens Tech pay, then the line reads "Removed person"', () => {
    const pay: TechPay = {
      timeZone: "America/Chicago",
      month: "2026-11",
      techs: [
        {
          techId: DANI,
          name: null,
          jobsDone: 5,
          revenueCents: 500000,
          partsPaidBackCents: 0,
          shareCents: 200000,
        },
      ],
      total: { jobsDone: 5, revenueCents: 500000, partsPaidBackCents: 0, shareCents: 200000 },
    };

    const rows = techPayRows(pay);

    expect(rows[0]).toMatchObject({ id: DANI, name: "Removed person", share: "$2,000.00" });
  });
});

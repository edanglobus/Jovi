// Spec: agent-os/specs/2026-12-19-1100-removed-person-label (B283, Web money and reports): Dani
// was erased in Key Pro; her report lines keep her tech id and the API answers her name as null.
import { DAY_HOURS, type MonthBreakdowns, type TechPay, WEEKDAYS } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { highlightCards, techRows } from "./breakdowns";
import { drillTargets } from "./drill-links";
import { techPayRows } from "./tech-pay";

const DANI = "0193b6a0-7c00-7000-8000-0000000000a3";

const november = (byTech: MonthBreakdowns["byTech"]): MonthBreakdowns => ({
  timeZone: "America/Chicago",
  month: "2026-11",
  scope: "business",
  revenueByMonth: [{ month: "2026-11", revenueCents: 500000 }],
  bestMonth: "2026-11",
  profitByJobType: [],
  byTech,
  byPaymentMethod: [],
  byLeadSource: [],
  byWeekday: Array.from({ length: WEEKDAYS }, (_, weekday) => ({
    weekday,
    jobsDone: 0,
    revenueCents: 0,
  })),
  byHour: Array.from({ length: DAY_HOURS }, (_, hour) => ({ hour, jobsDone: 0, revenueCents: 0 })),
  highlights: [
    {
      kind: "top_tech",
      techId: DANI,
      name: null,
      revenueCents: 500000,
      jobsDone: 5,
      shareBasisPoints: 6000,
    },
  ],
});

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

  it('Given Dani as top tech or a by-tech line with a null name, when Olivia opens This month, then the highlight, the row (initial "R") and its drill link name "Removed person"', () => {
    const breakdowns = november([{ techId: DANI, name: null, jobsDone: 5, revenueCents: 500000 }]);

    const [highlight] = highlightCards(breakdowns);
    const [row] = techRows(breakdowns.byTech);
    const link = drillTargets(breakdowns).techs[DANI];

    expect(highlight?.title).toBe("Removed person brought in 60% of revenue");
    expect(row).toMatchObject({ initial: "R", name: "Removed person", jobs: "5 jobs" });
    expect(link?.label).toBe("Open Removed person jobs, November 2026");
  });

  it('Given done jobs with no tech, when Olivia opens This month, then the by-tech line still reads "Unassigned"', () => {
    const breakdowns = november([{ techId: null, name: null, jobsDone: 2, revenueCents: 30000 }]);

    const [row] = techRows(breakdowns.byTech);

    expect(row).toMatchObject({ initial: "U", name: "Unassigned", jobs: "2 jobs" });
  });
});

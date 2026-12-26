// Spec: agent-os/specs/2026-12-23-2125-phone-my-month (B462): what a real browser must draw. On the `iphone` project.
// The stories it reads, by id (their pictures: stories.spec.ts), each as in design/v4/insights/phone-my-month*.png:
//
// phone-monthgrid--december              the calendar of December in a ChartCard, 22 days up to today
// phone-comparetable--two-employers      four job types at Bright Home and Apex, in a ChartCard
// phone-comparetable--three-employers    the same with Keyway: a type lists its employers under it
// phone-columnchart--two-employers       six months, two bars each, with a legend
// phone-runningchart--december           the blue card with three lines
//
// Spec: agent-os/specs/2026-12-24-0143-phone-insights (B461), as in design/v4/insights/phone-insights*.png:
// phone-barlist--best-per-job, --next-to-the-team, phone-columnchart--stacked, phone-heatgrid--*, phone-outlinechart--*, phone-tabpage--person
//
// Spec: agent-os/specs/2026-12-26-1610-phone-customers-back (B465): phone-columnchart--stacked-numbers, each part with its
// number inside; the last column's lower part has no room for one.
import { expect, test } from "@playwright/test";
import { box, open } from "./phone-page";

const STORIES = [
  "phone-monthgrid--december",
  "phone-comparetable--two-employers",
  "phone-comparetable--three-employers",
  "phone-columnchart--two-employers",
  "phone-runningchart--december",
  "phone-barlist--best-per-job",
  "phone-barlist--next-to-the-team",
  "phone-columnchart--stacked",
  "phone-columnchart--stacked-numbers",
  "phone-heatgrid--busy",
  "phone-heatgrid--empty",
  "phone-outlinechart--line",
  "phone-outlinechart--bars",
  "phone-tabpage--person",
];

for (const width of [320, 393]) {
  for (const story of STORIES) {
    test(`Given ${width} wide, then nothing is cut and nothing scrolls sideways: ${story}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 852 });
      await open(page, story);

      const wide = await page.evaluate(() => {
        const { scrollWidth, clientWidth } = document.documentElement;
        const words = [...document.querySelectorAll("#storybook-root *")].filter(
          (element) => element.children.length === 0 && element.textContent,
        );
        const cut = words.filter((element) => element.scrollWidth > element.clientWidth + 1);
        return { over: scrollWidth - clientWidth, cut: cut.map((element) => element.textContent) };
      });

      expect(wide.over).toBeLessThanOrEqual(0);
      expect(wide.cut).toEqual([]);
    });
  }
}

test("Given a tech taps a day in the calendar, then each day is 48 high and its touch area leaves no gap in the row", async ({
  page,
}) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await open(page, "phone-monthgrid--december");

  // December 6 to 12: a whole week, Sunday to Saturday.
  const week = await Promise.all((await page.getByRole("button").all()).slice(5, 12).map(box));

  expect(new Set(week.map(({ y }) => Math.round(y))).size).toBe(1);
  for (const [index, day] of week.entries()) {
    expect(day.height).toBeGreaterThanOrEqual(48);
    const next = week[index + 1];
    if (next) expect(next.x - day.endX).toBeLessThanOrEqual(1);
  }
});

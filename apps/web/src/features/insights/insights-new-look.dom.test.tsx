// Insights in the new look (B913): the same cards, numbers and links as before; the colors are in @jovi/ui/web
// (flat-look.test.tsx) and @jovi/tokens.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Money and Insights on the web)
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api, endPage, ok, openPage, startPage } from "../../../test/insights-page.fake";
import { pictureOf } from "../../../test/object-picture";
import { decemberValue, finishedValue, numbersOf } from "../../../test/owner-insights.fake";
import { LinkProvider } from "../ui";
import { ArchivePage, ComparePage, InsightsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/insights-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/insights-page.fake")).fakeAuth);
const look = vi.hoisted(() => ({ setting: "off" }));
vi.mock("../../config", () => ({ getConfig: () => ({ EXPO_PUBLIC_NEW_LOOK: look.setting }) }));

const start = () => {
  startPage();
  vi.setSystemTime(new Date("2026-12-22T18:00:00Z"));
  api.answers.getOwnerInsights = ({ query }) =>
    ok(
      typeof query?.month === "string" && query.month !== "2026-12"
        ? finishedValue(query.month)
        : decemberValue(),
    );
};
beforeEach(start);
afterEach(endPage);

/** The page's markup. React's own ids count up, so they are left out. */
async function drawn(setting: string) {
  look.setting = setting;
  await openPage(
    {
      month: InsightsPage,
      history: ArchivePage,
      compare: ComparePage,
      tech: () => <h1>One tech</h1>,
      shell: (page) => page,
      LinkProvider,
    },
    "/insights",
  );
  return document.body.innerHTML.replace(/_r_[a-z0-9]+_/g, "id");
}

it("Given the new look, then every card, number and link of Insights is the one of today", async () => {
  const today = await drawn("off");
  await endPage();
  start();
  const isNew = await drawn("on");

  expect(today).toContain("$10,474");
  expect(isNew).toBe(today);
});

it("Given a month with no closed job, then the new look has a measuring tape beside the words and Change date range, and today's look its icon", async () => {
  const nothing = () => ok(finishedValue("2026-11", numbersOf(0, 0, 0, 0, 0)));
  api.answers.getOwnerInsights = nothing;
  await drawn("off");
  const today = pictureOf(document);
  await endPage();
  start();
  api.answers.getOwnerInsights = nothing;
  await drawn("on");

  expect(today).toBeUndefined();
  expect(pictureOf(document)).toBe("insights");
  expect(document.body.textContent).toContain("Nothing collected in this period");
  expect(document.body.textContent).toContain("Change date range");
});

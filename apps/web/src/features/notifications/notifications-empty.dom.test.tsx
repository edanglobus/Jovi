// Spec: agent-os/specs/2026-12-25-2130-web-empty-notices (B331): the notifications panel with nothing
// in it. The bell and its panel; the API and the signed in person are fakes (test/jobs-page.fake.tsx).
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  auth,
  B,
  button,
  dialog,
  failed,
  lines,
  NOW,
  never,
  ok,
  openFresh,
  press,
  setUp,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { NotificationsBell } from ".";
import { loadPanel } from "./hooks/use-panel";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const EMPTY = "No notifications yet";
const HEAR = "You hear from us when";
const TAKEN = ["A tech takes a job", "Or nobody does in time, so you can send it on"];
const CLOSED = ["A job is closed", "With the amount the customer paid"];
const BACK = ["A tech gives a job back", "So you can send it to someone else"];
const OFFER = ["You get a job offer", "Accept it or pass"];
const CHANGES = ["A job changes", "Or is canceled"];
const EVERY = ["job.view_all", "balance.view_all", "job.accept"];
const ALL_ROWS = [...TAKEN, ...CLOSED, ...BACK, ...OFFER, ...CHANGES];

const list = (items: unknown[]) => () => ok({ items, nextCursor: null });
const notice = {
  id: "0193b6a0-7c00-7000-8000-0000000000d1",
  businessId: A,
  category: "job_taken",
  jobId: null,
  createdAt: NOW,
  readAt: null,
  businessName: "Rossi Locksmith",
  jobTitle: "Lockout",
  jobNumber: null,
  amountCents: null,
  exportId: null,
  addedJob: null,
};

async function openPanel(businesses: Record<string, string[]> = { [A]: EVERY }) {
  auth.businesses = businesses;
  await openFresh(<NotificationsBell />);
  await press(button("Notifications"));
}
/** The panel's texts under its title, from the top. */
const panel = () => lines(dialog()).slice(1);

// The panel comes in its own file: a slow machine must not read the page before it is there.
beforeAll(loadPanel);
beforeEach(() => {
  setUp();
  api.answers.listNotifications = list([]);
});
afterEach(tearDown);

describe("a helpful empty notifications panel on the web", () => {
  it('Given no notifications and every permission, when the panel opens, then it says "No notifications yet" and "You hear from us when" with a tech takes a job, a job is closed, a tech gives a job back, you get a job offer and a job changes, each once with its line, and nothing about a week', async () => {
    await openPanel();

    expect(panel()).toEqual([EMPTY, HEAR, ...ALL_ROWS]);
    expect(words(dialog())).not.toMatch(/week/i);
  });

  it("Given the empty panel, when it shows, then it has no link and no button but its own close", async () => {
    await openPanel();

    expect(panel()).toContain(HEAR);
    const actions = dialog()?.querySelectorAll('button, a, [role="button"], [role="link"]') ?? [];
    expect([...actions].map((one) => one.getAttribute("aria-label"))).toEqual([
      "Close notifications",
    ]);
  });

  it('Given one notification, or a list that is loading or failed, when the panel shows, then "You hear from us when" is not there', async () => {
    await openPanel();
    const whenEmpty = words(dialog());

    const others: string[] = [];
    for (const answer of [list([notice]), never, () => failed("internal")]) {
      api.answers.listNotifications = answer;
      await openPanel();
      others.push(words(dialog()));
    }

    expect(whenEmpty).toContain(HEAR);
    expect(others[0]).toContain("Lockout");
    expect(others[1]).toContain("Loading notifications");
    expect(others[2]).toContain("We couldn't load your notifications.");
    for (const shownThen of others) expect(shownThen).not.toContain(HEAR);
  });

  it('Given `job.view_all` but not `balance.view_all` or `job.accept`, when the empty panel shows, then only the first three rows show, and "A job is closed" says nothing about an amount', async () => {
    await openPanel({ [A]: ["job.view_all"] });

    expect(panel()).toEqual([EMPTY, HEAR, ...TAKEN, "A job is closed", ...BACK]);
  });

  it("Given `job.view_all` in one business and `job.accept` in another, when the empty panel shows, then all five rows show, each once", async () => {
    await openPanel({ [A]: ["job.view_all", "balance.view_all"], [B]: ["job.accept"] });

    expect(panel()).toEqual([EMPTY, HEAR, ...ALL_ROWS]);
  });

  it('Given none of these actions, when the empty panel shows, then it says "No notifications yet" with no card', async () => {
    await openPanel();
    const withActions = panel();

    await openPanel({ [A]: ["customer.view"] });

    expect(withActions).toContain(HEAR);
    expect(panel()).toEqual([EMPTY]);
  });
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Notifications, B958, picture 41): what still needs the owner on top,
// with Assign; log ins in one row. The API and the signed in person are fakes (test/jobs-page.fake.tsx).
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  auth,
  button,
  dialog,
  kevin,
  lines,
  NOW,
  ok,
  openFresh,
  page,
  press,
  sentTo,
  setUp,
  tearDown,
} from "../../../test/jobs-page.fake";
import { NotificationsBell } from ".";
import { loadPanel } from "./hooks/use-panel";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);
vi.mock("../new-look", () => ({ useIsNewLook: () => true }));

const idOf = (end: string) => `0193b6a0-7c00-7000-8000-0000000000${end}`;
const notice = (end: string, category: string, parts: object = {}) => ({
  id: idOf(end),
  businessId: A,
  category,
  jobId: null,
  createdAt: NOW,
  readAt: null,
  businessName: "Rossi Locksmith",
  jobTitle: null,
  jobNumber: null,
  amountCents: null,
  exportId: null,
  addedJob: null,
  ...parts,
});
const job = (area: string) => ({ area, scheduledAt: null, urgent: false, techFirstName: "Dana" });
const NOTICES = [
  notice("d1", "new_device_login"),
  notice("d2", "new_device_login"),
  notice("d3", "job_closed", {
    jobId: idOf("b2"),
    jobTitle: "House lockout",
    amountCents: 21900,
    job: job("Springfield"),
  }),
  notice("d4", "job_handed_back", {
    jobId: idOf("b1"),
    jobTitle: "Rekey",
    job: job("Springfield"),
  }),
];

async function openPanel() {
  auth.businesses = { [A]: ["job.view_all", "job.assign", "balance.view_all"] };
  await openFresh(<NotificationsBell isNewLook />);
  await press(button("Notifications"));
}
const shown = () => lines(dialog()).slice(1);

// The panel comes in its own file: a slow machine must not read the page before it is there.
beforeAll(loadPanel);
beforeEach(() => {
  setUp();
  api.answers.listNotifications = () => ok({ items: NOTICES, nextCursor: null });
  api.answers.readNotification = () => ok({ notification: {} });
  api.table = () => page([kevin({ id: idOf("b1") })]);
});
afterEach(tearDown);

describe("notifications by what they need", () => {
  it("Given a job that came back and has no tech, then it is on top with Assign, then today, then the log ins in one row", async () => {
    await openPanel();

    const all = shown();
    expect(all.filter((line) => !/^(Now|Mark all read)$/.test(line))).toEqual([
      "Needs you",
      "Dana gave a job back",
      "Rekey, Springfield, just now",
      "Assign",
      "Today",
      "Dana finished a job",
      "House lockout, $219.00",
      "Your account",
      "2 new log ins",
      "The last one just now. Not you?",
    ]);
    const assign = [...(dialog()?.querySelectorAll("a") ?? [])].find(
      (one) => one.textContent === "Assign",
    );
    expect(assign?.getAttribute("href")).toBe(`/jobs?job=${idOf("b1")}`);
    expect(assign?.getAttribute("aria-label")).toBe("Assign. Dana gave a job back");
  });

  it("Given somebody took it since, or the jobs can't be read, then it is under its day", async () => {
    api.table = () => page([]);
    await openPanel();

    expect(shown()).not.toContain("Needs you");
    expect(shown()).toContain("Rekey, Springfield");
  });

  it("Given the log ins are pressed, then each is marked read", async () => {
    await openPanel();
    const logins = [...(dialog()?.querySelectorAll("a") ?? [])].find((one) =>
      one.textContent?.includes("log ins"),
    );
    expect(logins?.getAttribute("href")).toBe("/settings/account");
    logins?.addEventListener("click", (event) => event.preventDefault());
    await press(logins as unknown as HTMLButtonElement);

    expect(sentTo("readNotification")).toHaveLength(2);
  });
});

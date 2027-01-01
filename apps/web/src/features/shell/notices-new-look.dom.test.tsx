// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B916): the bell's panel, in the shell in the new look.
import type { ListedNotification } from "@jovi/shared";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import {
  A,
  api,
  button,
  dialog,
  NOW,
  ok,
  open,
  press,
  setUp,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { loadPanel } from "../notifications";
import { AppShell } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const DAY_MS = 24 * 60 * 60_000;
const notice = (n: number, parts: Partial<ListedNotification>): ListedNotification => ({
  id: `0193b6a0-7c00-7000-8000-0000000000b${n}`,
  businessId: A,
  category: "job_taken",
  jobId: null,
  createdAt: NOW,
  readAt: null,
  businessName: "Rossi Services",
  jobTitle: null,
  jobNumber: null,
  amountCents: null,
  exportId: null,
  addedJob: null,
  ...parts,
});
const shell = (isNewLook: boolean) => (
  <AppShell pathname="/" businesses={{ [A]: ["job.view_all"] }} isNewLook={isNewLook}>
    <p>The page</p>
  </AppShell>
);
/** The color of each notice's icon. */
const marks = () =>
  [...panel().querySelectorAll("li")].map(
    (row) => row.querySelector('[class*="bg-step-"]')?.className.match(/bg-step-([\w-]+)/)?.[1],
  );
const panel = () => {
  const found = dialog();
  if (!found) throw new Error("no panel");
  return found;
};
const headings = () => [...panel().querySelectorAll("h3")].map((one) => one.textContent);

// The panel is not in the first load: here it is there before the bell is pressed.
beforeAll(loadPanel);
beforeEach(() => {
  setUp();
  const longAgo = new Date(Date.parse(NOW) - 5 * DAY_MS).toISOString();
  api.answers.listNotifications = () =>
    ok({
      items: [
        notice(1, { category: "job_not_taken" }),
        notice(2, { category: "job_closed", createdAt: longAgo, readAt: NOW }),
      ],
      nextCursor: null,
    });
});
afterEach(tearDown);

it("Given the new look, then the notices stand under their time, and a new one still says so", async () => {
  await open(shell(true));
  await press(button("Notifications"));

  expect(headings()).toEqual(["Today", "Earlier"]);
  expect(marks()).toEqual(["needs-tech", "done"]);
  expect(words(panel())).toContain("Nobody took the job yet");
  expect(words(panel())).toContain("A job is done");
  expect(panel().querySelectorAll('[aria-label="Unread"]')).toHaveLength(1);
});

it("Given the new look is off, then it is today's one list", async () => {
  await open(shell(false));
  await press(button("Notifications"));

  expect(headings()).toEqual([]);
  expect(marks()).toEqual([undefined, undefined]);
  expect(panel().querySelectorAll("ul")).toHaveLength(1);
});

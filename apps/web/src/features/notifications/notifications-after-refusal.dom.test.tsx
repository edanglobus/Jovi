// Spec: agent-os/specs/2026-12-24-1100-web-no-business (B566): the notifications panel after a refusal. The
// bell and its panel on the app's query client, every draw looked at (test/after-refusal.fake.tsx);
// the API is a fake (test/jobs-page.fake.tsx).
import type { ListedNotification } from "@jovi/shared";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  askInto500,
  OnAppClient,
  REFUSALS,
  refusal,
  refuse,
  seenSince,
  serverError,
  startAppClient,
} from "../../../test/after-refusal.fake";
import {
  A,
  api,
  button,
  dialog,
  inDialog,
  NOW,
  ok,
  open,
  press,
  setUp,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { NotificationsBell } from ".";
import { loadPanel } from "./hooks/use-panel";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const EXPORT = "0193b6a0-7c00-7000-8000-0000000000e1";
const READY = "Your Excel file is ready";
const GONE = "This file is no longer available";
const FAILED = "We couldn't get the file. Try again.";

const notice = (n: number, parts: Partial<ListedNotification>): ListedNotification => ({
  id: `0193b6a0-7c00-7000-8000-0000000000b${n}`,
  businessId: A,
  category: "job_taken",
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
const readyExport = () =>
  ok({
    export: {
      id: EXPORT,
      businessId: A,
      state: "ready",
      jobs: 2480,
      createdAt: "2026-12-22T17:50:00.000Z",
      readyAt: "2026-12-22T17:55:00.000Z",
      expiresAt: "2026-12-29T17:55:00.000Z",
    },
    link: { url: "https://files.test/e1.xlsx", expiresAt: "2026-12-22T20:15:00.000Z" },
  });
const set = (route: string) => (answer: () => unknown) => {
  api.answers[route] = answer;
};
async function openPanel() {
  await open(
    <OnAppClient>
      <NotificationsBell />
    </OnAppClient>,
  );
  await press(button("Notifications"));
}

// The panel comes in its own file: a slow machine must not read the page before it is there.
beforeAll(loadPanel);
beforeEach(() => {
  setUp();
  api.answers.listNotifications = () =>
    ok({
      items: [
        notice(1, { category: "export_ready", exportId: EXPORT }),
        notice(2, { jobTitle: "Lockout" }),
      ],
      nextCursor: null,
    });
  api.answers.getExport = readyExport;
  startAppClient();
});
afterEach(tearDown);

describe("Notifications after a refusal", () => {
  it.each(REFUSALS)(
    "Given the notifications are refused (%s), when the next read gets a 500, then no notification shows",
    async (code) => {
      await openPanel();
      const held = ["A tech took the job", "Lockout", READY].filter((one) =>
        words(dialog()).includes(one),
      );

      const refused = await refuse(set("listNotifications"), code);
      await askInto500(set("listNotifications"));

      expect(held).toHaveLength(3);
      expect(refused.panel).toContain("We couldn't load your notifications.");
      expect(seenSince(["A tech took the job", "Lockout", READY])).toEqual([]);
    },
  );

  it('Given an export\'s read gets `no_business`, then its row says "This file is no longer available" with no Download', async () => {
    await openPanel();
    const held = inDialog("Download");

    const refused = await refuse(set("getExport"), "no_business");

    expect(held).toBeDefined();
    expect(refused.panel).toContain(GONE);
    expect(inDialog("Download")).toBeUndefined();
  });

  it.each(REFUSALS)(
    'Given a Download is refused (%s), then its row says "This file is no longer available"',
    async (code) => {
      await openPanel();
      const held = words(dialog()).includes(READY);
      api.answers.getExport = () => refusal(code);

      await press(inDialog("Download"));

      expect(held).toBe(true);
      expect(words(dialog())).toContain(GONE);
      expect(words(dialog())).not.toContain(FAILED);
      expect(inDialog("Download")).toBeUndefined();
    },
  );

  // A guard: it holds today.
  it("Given a Download gets a 500, then its words and Download are as today (guard)", async () => {
    await openPanel();
    api.answers.getExport = serverError;

    await press(inDialog("Download"));

    expect(words(dialog())).toContain(FAILED);
    expect(inDialog("Download")?.disabled).toBe(false);
  });
});

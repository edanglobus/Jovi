// Spec: agent-os/specs/2026-12-24-0732-web-last-old-buttons (B588): Notifications. The bell and its panel
// with their hooks; the API and the signed in person are fakes (test/jobs-page.fake.tsx).
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  button,
  failed,
  inDialog,
  later,
  NOW,
  ok,
  open,
  press,
  sentTo,
  setUp,
  shown,
  tearDown,
} from "../../../test/jobs-page.fake";
import { variantOf } from "../../../test/v4-button.fake";
import { NotificationsBell } from ".";
import { loadPanel } from "./hooks/use-panel";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const EXPORT = "0193b6a0-7c00-7000-8000-0000000000e1";
const FILE_URL = "https://files.example.invalid/e1.xlsx";
const notices = () =>
  ok({
    items: [
      {
        id: "0193b6a0-7c00-7000-8000-0000000000f1",
        businessId: A,
        category: "export_ready",
        jobId: null,
        createdAt: NOW,
        readAt: null,
        businessName: "Rossi Locksmith",
        jobTitle: null,
        jobNumber: null,
        amountCents: null,
        exportId: EXPORT,
        addedJob: null,
      },
    ],
    nextCursor: null,
  });
const readyExport = () =>
  ok({
    export: {
      id: EXPORT,
      businessId: A,
      state: "ready",
      jobs: 2480,
      createdAt: NOW,
      readyAt: NOW,
      expiresAt: "2026-12-29T18:00:00.000Z",
    },
    link: { url: FILE_URL, expiresAt: "2026-12-22T20:20:00.000Z" },
  });

let started: (string | null)[];
async function openPanel() {
  await open(<NotificationsBell />);
  await press(button("Notifications"));
}

// The panel comes in its own file: a slow machine must not read the page before it is there.
beforeAll(loadPanel);
beforeEach(() => {
  setUp();
  started = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    started.push(this.getAttribute("href"));
  });
  api.answers = {
    listNotifications: notices,
    getExport: readyExport,
    readNotification: () => ok({ notification: {} }),
  };
});
afterEach(() => {
  tearDown();
  vi.restoreAllMocks();
});

describe("the last old buttons of Notifications", () => {
  it("Given an export that is ready, then Download is a v4 secondary button, and a press starts the file once", async () => {
    await openPanel();
    const look = variantOf(inDialog("Download"));

    await press(inDialog("Download"));

    expect(started).toEqual([FILE_URL]);
    expect(look).toBe("secondary");
  });

  it("Given the file is being asked for, then Download is `disabled` and a second press asks nothing", async () => {
    await openPanel();
    const before = sentTo("getExport").length;
    api.answers.getExport = () => later().promise;
    await press(inDialog("Download"));
    const download = inDialog("Download");
    const seen = { off: download?.disabled, look: variantOf(download) };

    await press(download);

    expect(sentTo("getExport")).toHaveLength(before + 1);
    expect(started).toEqual([]);
    expect(seen).toEqual({ off: true, look: "secondary" });
  });

  it("Given the notices can't be read, then Try again is a v4 secondary button, and a press reads them again", async () => {
    api.answers.listNotifications = () => failed("internal");
    await openPanel();
    const look = variantOf(inDialog("Try again"));
    const before = sentTo("listNotifications").length;
    api.answers.listNotifications = notices;

    await press(inDialog("Try again"));

    expect(sentTo("listNotifications")).toHaveLength(before + 1);
    expect(inDialog("Try again")).toBeUndefined();
    expect(shown()).toContain("Your Excel file is ready");
    expect(look).toBe("secondary");
  });
});

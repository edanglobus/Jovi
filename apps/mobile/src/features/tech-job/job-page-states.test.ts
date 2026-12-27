// Spec: agent-os/specs/2026-12-26-1600-phone-offer-pages-v4 (B642), "Canceled job and job page", "Location" and
// the 404 line of "Permissions". The real job page, its hooks and its parts run on the stand-in screen over
// a fake API. The words of a canceled job: canceled.test.ts. What a move does: status-point.test.ts.
import type { CanceledJob } from "@jovi/shared";
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  backToFront,
  bad,
  fakeRoutes,
  good,
  held,
  leave,
  never,
  open,
  phoneIn,
  seen,
  settle,
  start,
} from "../../../test/screen.fake";
import { A, at, B, savedMove, scheduled, TECH, workOf } from "./fake-today";
import { JobScreen } from "./screens/JobScreen";
import type { PermissionStatus } from "./status-point";

const outbox = vi.hoisted(() => ({ items: [] as unknown[] }));
/** The phone's location: what it says now, and what its own dialog answers. */
const phone = vi.hoisted(() => ({
  status: "unavailable" as string,
  ask: async (): Promise<unknown> => "denied",
  /** How many times a place was read. */
  reads: 0,
}));

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../estimates", () => ({ EstimateCard: "EstimateCard" }));
// The read goes to the fake API; the copy kept on the phone has its own tests.
vi.mock("../my-schedule", async () => {
  const { valueOrThrow } = await import("../auth");
  return {
    scheduleKey: ["mySchedule"],
    showMovedRow: async () => undefined,
    readSavedJobWork: async (_userId: string, businessId: string, jobId: string) => {
      const input = { params: { jobId }, query: { businessId } };
      return { value: valueOrThrow((await seen.api("getJobWork", input)) as never), saved: false };
    },
  };
});
vi.mock("./hooks/phone-location", () => ({
  phoneLocation: {
    status: async () => phone.status,
    ask: () => phone.ask(),
    recent: async () => null,
    current: async () => {
      phone.reads += 1;
      return { lat: 40.7, lng: -74 };
    },
  },
}));
vi.mock("./hooks/use-business-name", () => ({ useBusinessName: () => null }));
vi.mock("./hooks/use-close-outbox", () => ({
  sendRound: () => undefined,
  useCloseOutbox: () => ({ items: outbox.items, outbox: {}, ready: true, broken: 0 }),
}));

const row = scheduled("c1", "17:15");
const work = workOf(row, "Sarah Miller");
const NO_JOB = "This job is no longer yours or it was closed.";
const canceledJob: CanceledJob = {
  id: row.id,
  number: 1042,
  businessName: "Key Pro",
  jobType: { name: "Lockout", icon: "key" },
  start: at("17:15"),
  canceledAt: at("09:00"),
  reason: "Customer canceled",
};

/** What the tech said on the location page, as the phone keeps it (B802). */
const noteOf = (businessId: string) => `jovi.location.${seen.userId}.${businessId}`;
const saysYes = () => void seen.kept.set(noteOf(A), "yes.0");

async function openJob(routes: Parameters<typeof fakeRoutes>[0] = {}) {
  const api = fakeRoutes({
    getJobWork: () => good(work),
    moveJobStatus: ({ body }) => good({ job: { ...work.job, status: body?.status } }),
    ...routes,
  });
  const page = await open(() => jsx(JobScreen, { businessId: A, jobId: row.id }));
  return { page, api };
}
const canceledRoutes = {
  getJobWork: () => bad("not_found", 404),
  getCanceledJob: () => good({ canceledJob }),
};

beforeEach(async () => {
  await start("2026-12-22T15:41:00.000Z");
  phoneIn("America/Chicago");
  seen.businesses = { [A]: TECH };
  outbox.items = [];
  phone.status = "unavailable" satisfies PermissionStatus;
  phone.ask = async () => "denied";
  phone.reads = 0;
});
afterEach(async () => {
  await leave();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("Canceled job and job page", () => {
  it('Given a job the owner canceled, then the page shows "Job canceled", its number and business, type and time, who canceled it, when and why, and the Money, Schedule and Customer rows, all from v4 parts', async () => {
    const { page } = await openJob(canceledRoutes);

    const rows = ["Money", "Schedule", "Customer"].map((title) => page.row(title)?.value);

    expect(page.words()).toEqual(
      expect.arrayContaining([
        "Job canceled",
        "#1042 · Key Pro",
        "Lockout · Today 5:15 PM",
        "Canceled by Key Pro",
        "9:00 AM · Reason: Customer canceled.",
      ]),
    );
    expect(rows).toEqual(["No money moves", "Removed from your day", "Hidden after cancel"]);
    expect(page.row("Canceled by Key Pro")?.line).toBe("9:00 AM · Reason: Customer canceled.");
    expect(page.oldKit()).toEqual([]);
  });

  it("Given that page opened with nothing behind it, when Today is pressed, then Today opens", async () => {
    seen.behind = false;
    const { page } = await openJob(canceledRoutes);

    await page.press("Today");

    expect(page.words()).toContain("Job canceled");
    expect(seen.router.replace).toHaveBeenCalledWith("/today");
  });

  it.each([
    ["404, and not canceled", "not_found", 404],
    ["403", "permission_denied", 403],
  ])(
    'Given a job that is no longer the tech\'s, then only "This job is no longer yours or it was closed." and Back to Today show, from v4 parts (%s)',
    async (_what, code, status) => {
      const { page } = await openJob({
        getJobWork: () => bad(code, status),
        getCanceledJob: () => bad("not_found", 404),
      });
      const words = page.words();
      const kit = page.oldKit();

      await page.press("Back to Today");

      expect(words).toEqual([NO_JOB, "Back to Today"]);
      expect(kit).toEqual([]);
      expect(seen.router.replace).toHaveBeenCalledWith("/today");
    },
  );

  it('Given a move that waits on the phone, then "Status update pending" and its line show in a row that is read as an alert', async () => {
    outbox.items = [savedMove(row, "on_the_way")];

    const { page } = await openJob();

    const alert = page.all().find(({ props }) => props.role === "alert");
    expect(page.row("Status update pending")?.line).toBe(
      "You marked this job On the way. It will sync when a connection returns.",
    );
    expect(alert?.kids).toEqual([expect.objectContaining({ type: "ListRow" })]);
    // One stop for a screen reader: title and line together.
    expect(page.row("Status update pending")?.accessible).toBe(true);
    expect(page.alerts()).toBe(1);
    expect(page.oldKit()).toEqual([]);
  });

  it("Given the job page loading, then its words show as on the offer page", async () => {
    const { page } = await openJob({ getJobWork: never });

    expect(page.words()).toEqual(["Loading…"]);
    expect(page.red()).toEqual([]);
    expect(page.has("ReadNote")).toBe(true);
  });

  it.each([
    ["failed", bad("internal_error", 500), "We couldn't load this job.", true],
    [
      "with no connection",
      bad("service_unavailable"),
      "No connection. Try again when you're back online.",
      false,
    ],
  ])(
    "Given the job page %s, then its words show as on the offer page",
    async (_what, answer, words, isRed) => {
      const { page, api } = await openJob({ getJobWork: () => answer });
      const shown = page.words();
      const red = page.red();
      const kit = page.oldKit();
      const before = api.asked("getJobWork").length;
      api.routes.getJobWork = () => good(work);

      await page.press("Try again");

      expect(shown).toContain(words);
      expect(red).toEqual(isRed ? [words] : []);
      expect(kit).toEqual([]);
      expect(api.asked("getJobWork")).toHaveLength(before + 1);
      expect(page.words()).toContain("Lockout");
    },
  );
});

describe("Location", () => {
  /** The owner turned it on (B802), unless a test says other. */
  beforeEach(() => {
    seen.names = [
      { id: A, name: "Key Pro", locationOn: true },
      { id: B, name: "Bob Locks", locationOn: true },
    ];
  });
  const TITLE = "Share your location for jobs";
  const NO_POINT = { businessId: A, status: "on_the_way", techId: expect.any(String) };

  it("Given On my way for the first time, then the explainer shows its title, words, both points, Continue and Don't share from v4 parts", async () => {
    phone.status = "undetermined";
    const { page, api } = await openJob();

    await page.press("On my way");

    expect(page.words()).toEqual(
      expect.arrayContaining([
        TITLE,
        "When you tap “On my way”, we save for Key Pro where you were at that moment or up to 15 seconds before. When you tap “I've arrived”, we save where you are. When a job offer shows, we use where you are to say how far it is, and don't save it. You can say no and still do the job.",
        "Only while the app is open",
        "Never in the background",
        "You can turn it off",
        "In Me, or in your phone's settings",
        "Continue",
        "Don't share",
      ]),
    );
    expect(page.oldKit()).toEqual([]);
    expect(page.has("SheetPage")).toBe(true);
    expect(api.asked("moveJobStatus")).toEqual([]);
  });

  it("Given On my way for the first time, then each button gives the same answer as before: Don't share moves with no point and never asks the phone, Continue asks it", async () => {
    phone.status = "undetermined";
    const ask = vi.fn(async () => "denied");
    phone.ask = ask;
    const { page, api } = await openJob();
    await page.press("On my way");

    await page.press("Don't share");
    const notNow = { asked: ask.mock.calls.length, moves: api.asked("moveJobStatus") };
    await leave();
    seen.kept.clear();
    const second = await openJob();
    await second.page.press("On my way");
    await second.page.press("Continue");

    expect(notNow.asked).toBe(0);
    expect(notNow.moves.map(({ body }) => body)).toEqual([NO_POINT]);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(second.api.asked("moveJobStatus")).toEqual([]);
    expect(second.page.words()).toContain("Location is off");
  });

  it("Given location is off, then the page shows what is not shared, and the settings row and Open Settings both open the phone's settings; Continue without goes on", async () => {
    phone.status = "denied";
    saysYes();
    const { page, api } = await openJob();
    await page.press("On my way");
    const words = page.words();
    const settings = page.row("Open phone settings");
    const kit = page.oldKit();

    await page.press("Open phone settings");
    const byRow = seen.openSettings.mock.calls.length;
    await page.press("On my way");
    await page.press("Open Settings");
    const byButton = seen.openSettings.mock.calls.length;
    const movesBefore = api.asked("moveJobStatus").length;
    await page.press("On my way");
    await page.press("Continue without");

    expect(words).toEqual(
      expect.arrayContaining([
        "Location is off",
        "You can still do this job.",
        "Location not shared",
        "Your business won't see where you were at each step.",
      ]),
    );
    expect([byRow, byButton]).toEqual([1, 2]);
    expect(movesBefore).toBe(0);
    expect(api.asked("moveJobStatus").map(({ body }) => body)).toEqual([NO_POINT]);
    expect(settings).toMatchObject({ onPress: expect.any(Function) });
    expect(kit).toEqual([]);
  });

  // Spec: agent-os/specs/2026-12-26-2300-location-per-tech (B802)
  it.each([
    ["off for the tech", [{ id: A, name: "Key Pro", locationOn: false }]],
    ["not in an older API's answer", [{ id: A, name: "Key Pro" }]],
    ["not read yet", undefined],
  ])(
    "Given location is %s, when On my way is tapped, then no page shows, the phone is not asked and the move has no point",
    async (_what, names) => {
      seen.names = names;
      phone.status = "granted";
      saysYes();
      const { page, api } = await openJob();

      await page.press("On my way");

      expect(page.words()).not.toContain(TITLE);
      expect(phone.reads).toBe(0);
      expect(api.asked("moveJobStatus").map(({ body }) => body)).toEqual([NO_POINT]);
    },
  );

  it("Given the phone allowed location for another business, when On my way is tapped here for the first time, then the page still shows; Continue sends the point and the page does not show again", async () => {
    phone.status = "granted";
    phone.ask = async () => "granted";
    seen.kept.set(noteOf(B), "yes.0");
    const first = await openJob();
    await first.page.press("On my way");
    const asked = first.page.words().includes(TITLE);
    await first.page.press("Continue");
    await leave();
    const second = await openJob();
    await second.page.press("On my way");

    const point = { ...NO_POINT, location: { lat: 40.7, lng: -74 } };
    expect(asked).toBe(true);
    expect(first.api.asked("moveJobStatus").map(({ body }) => body)).toEqual([point]);
    expect(second.page.words()).not.toContain(TITLE);
    expect(second.api.asked("moveJobStatus").map(({ body }) => body)).toEqual([point]);
  });

  it.each([
    ["Don't share", "undetermined"],
    ["Continue without", "denied"],
  ])(
    "Given %s, then the next On my way asks nothing, reads nothing and has no point",
    async (no, status) => {
      phone.status = status;
      if (status === "denied") saysYes();
      const first = await openJob();
      await first.page.press("On my way");
      await first.page.press(no);
      await leave();
      phone.status = "granted";
      const { page, api } = await openJob();
      await page.press("On my way");

      expect(page.words()).not.toContain(TITLE);
      expect(phone.reads).toBe(0);
      expect(api.asked("moveJobStatus").map(({ body }) => body)).toEqual([NO_POINT]);
    },
  );

  it("Given Continue on its way, then Don't share can't be pressed", async () => {
    phone.status = "undetermined";
    const dialog = held();
    phone.ask = dialog.route;
    const { page, api } = await openJob();
    await page.press("On my way");

    await page.press("Continue");
    const buttons = [page.button("Continue")?.loading, page.button("Don't share")?.disabled];
    await page.press("Don't share");

    expect(buttons).toEqual([true, true]);
    expect(api.asked("moveJobStatus")).toEqual([]);
  });
});

describe("Permissions", () => {
  it.each([
    ["canceled", canceledRoutes.getCanceledJob, "Job canceled"],
    ["not canceled", () => bad("not_found", 404), NO_JOB],
  ])(
    "Given a 404 for a job the page still holds, then nothing of its customer or address shows on the new page, as before (%s)",
    async (_what, getCanceledJob, title) => {
      const { page, api } = await openJob({ getCanceledJob });
      const before = page.text();
      api.routes.getJobWork = canceledRoutes.getJobWork;

      await backToFront("app");
      await settle();

      expect(before).toMatch(/Sarah Miller[\s\S]*12 Oak St/);
      expect(page.words()).toContain(title);
      expect(page.text()).not.toMatch(/Sarah|Miller|Oak|5550101|555-0101/);
      expect(page.canPress("Call")).toBe(false);
    },
  );
});

// Spec: agent-os/specs/2026-12-24-0642-phone-last-screens-v4 (B354), "My schedule" and "Permissions": the page
// on its real route.
import type { MySchedule, NotificationSetting, ScheduleJob } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  backToFront,
  bad,
  fakeRoutes,
  good,
  leave,
  never,
  open,
  seen,
  settle,
  signInAs,
  start,
} from "../../../test/screen.fake";
import ScheduleRoute from "../../app/(tabs)/my-schedule";

vi.mock("expo-status-bar", () => ({ StatusBar: "StatusBar" }));
vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("../appearance", () => ({ useIsNewLook: () => false, usePageBackground: () => undefined }));
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("expo-linking", async () => (await import("../../../test/screen.fake")).expoLinking());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("expo-file-system", async () =>
  (await import("../../../test/screen.fake")).expoFileSystem(),
);
vi.mock("expo-sharing", async () => (await import("../../../test/screen.fake")).expoSharing());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../brand", () => ({ AppLogo: "AppLogo", Mascot: "Mascot" }));
// Its door also exports screens; the route needs only where a job opens.
vi.mock("../tech-job", async () => vi.importActual<object>("../tech-job/routes"));

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const TOM = "0193b6a0-7c00-7000-8000-0000000000d2";
const TODAY = "2026-12-15";
const HOME = { id: A, name: "Bright Home", timeZone: "America/New_York", today: TODAY };
const FAST = { id: B, name: "Fast Fix", timeZone: "America/Chicago", today: TODAY };

const idOf = (n: number) => `0193b6a0-7c00-7000-8000-0000000000${n}`;
/** 2:00 PM in New York, 1:00 PM in Chicago. */
const job = (n: number, parts: Partial<ScheduleJob> = {}): ScheduleJob => ({
  id: idOf(n),
  businessId: A,
  status: "accepted",
  urgent: false,
  jobType: { name: "Car lockout", icon: "car" },
  address: "12 Oak St",
  start: "2026-12-15T19:00:00.000Z",
  scheduledAt: "2026-12-15T19:00:00.000Z",
  minutes: 30,
  day: TODAY,
  ...parts,
});
const TOMORROW = {
  day: "2026-12-16",
  start: "2026-12-16T15:00:00.000Z",
  scheduledAt: "2026-12-16T15:00:00.000Z",
};
const reminder = (enabled: boolean): NotificationSetting => ({
  category: "job_reminder",
  audience: "tech",
  enabled,
  locked: false,
});

let api: ReturnType<typeof fakeRoutes>;
const schedule = (jobs: ScheduleJob[], businesses: MySchedule["businesses"] = [HOME]) => {
  api.routes.getMySchedule = () => good({ businesses, jobs });
};
/** Intl puts a narrow space before AM and PM. */
const plain = (text: unknown) => String(text).replace(/\u202f/g, " ");

beforeEach(async () => {
  await start("2026-12-15T15:00:00.000Z");
  seen.businesses = { [A]: ["job.accept", "job.update_status"] };
  api = fakeRoutes({
    searchJobs: () => good({ items: [], nextCursor: null, totals: [] }),
    listNotificationSettings: () => good({ settings: [reminder(true)] }),
  });
  schedule([job(11)]);
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("My schedule", () => {
  it("Given jobs on two days, then each day is a card with its title and number of jobs, in the same order as before", async () => {
    schedule([job(11), job(12, { status: "arrived" }), job(13, TOMORROW)]);

    const page = await open(ScheduleRoute);

    const days = page.parts("GroupCard").map(({ title, count }) => [title, String(count)[0]]);
    expect(days).toEqual([
      ["Today, Tue, Dec 15", "2"],
      ["Tomorrow, Wed, Dec 16", "1"],
    ]);
    expect(page.canPress("Today")).toBe(true);
    expect(plain(page.text())).toContain("2 to do today, next at 2:00 PM");
  });

  it("Given a job, then its row shows the time in the business's zone, the job type, the address and the status word", async () => {
    schedule([job(11, { businessId: B, status: "arrived" })], [FAST]);

    const page = await open(ScheduleRoute);

    const rows = page.rows().map(({ title, line, end }) => [plain(title), line, end]);
    expect(rows).toEqual([["1:00 PM, Car lockout", "12 Oak St", "Arrived"]]);
  });

  it("Given an accepted job with a time and reminders on, then one line under the days says a reminder comes; given reminders off, then not", async () => {
    const on = await open(ScheduleRoute);
    const words = plain(on.text());
    const drawn = on.has("GroupCard");
    await leave();
    (seen.client as { clear(): void }).clear();
    api.routes.listNotificationSettings = () => good({ settings: [reminder(false)] });

    const off = await open(ScheduleRoute);

    expect(words).toContain("A reminder comes 30 minutes before each job.");
    expect(off.text()).toContain("Car lockout");
    expect(off.text()).not.toContain("reminder");
    expect(drawn).toBe(true);
  });

  // B584. Spec: agent-os/specs/2026-12-24-0925-owner-notices-open-job
  it("Given a refused settings read, when My schedule shows, then it opens and the reminder line names only the other business", async () => {
    schedule(
      [job(11), job(12, { businessId: B, jobType: { name: "Rekey", icon: "key" } })],
      [HOME, FAST],
    );
    const page = await open(ScheduleRoute);
    const before = page.words();
    api.routes.listNotificationSettings = ({ query }) =>
      query?.businessId === A
        ? bad("permission_denied", 403)
        : good({ settings: [reminder(true)] });

    await (seen.client as { invalidateQueries(): Promise<void> }).invalidateQueries();
    await settle();

    expect(before).toContain("A reminder comes 30 minutes before each job.");
    expect(page.text()).toContain("Car lockout");
    expect(page.words()).toContain("A reminder comes 30 minutes before each job of Fast Fix.");
  });

  it("Given a row, when pressed, then that job opens in its own business", async () => {
    schedule(
      [job(11), job(12, { businessId: B, jobType: { name: "Rekey", icon: "key" } })],
      [HOME, FAST],
    );
    const page = await open(ScheduleRoute);

    await page.press(String(page.rows().find(({ title }) => title.endsWith("Rekey"))?.title));

    expect(seen.router.push.mock.calls).toEqual([
      [{ pathname: "/job/[jobId]", params: { jobId: idOf(12), businessId: B } }],
    ]);
  });

  it('Given two businesses, then the chips filter the days; given one with no jobs is picked, then "Nothing booked for these days" shows and the chips stay', async () => {
    schedule([job(11), job(12, TOMORROW)], [HOME, FAST]);
    const page = await open(ScheduleRoute);
    const chips = page.chips();
    const all = page.rows().map((row) => row.line);

    await page.pick("Bright Home");
    const one = page.rows().map((row) => row.line);
    const picked = page.text();
    await page.pick("Fast Fix");

    expect(chips).toEqual(["All businesses, 2", "Bright Home", "Fast Fix"]);
    expect(picked).toContain("Tomorrow, Wed, Dec 16");
    expect(page.words()).toContain("Nothing booked for these days");
    expect(page.text()).not.toContain("Car lockout");
    expect(page.chips()).toEqual(chips);
    expect(page.has("EmptyRow")).toBe(true);
    expect(all).toEqual(["12 Oak St\nBright Home", "12 Oak St\nBright Home"]);
    expect(one).toEqual(["12 Oak St", "12 Oak St"]);
    expect(page.oldKit()).toEqual([]);
  });

  it("Given loading, failed or no connection with nothing read, then its words show, with a button for the last two that asks again", async () => {
    api.routes.getMySchedule = never;
    const loading = await open(ScheduleRoute);
    const loadingWords = loading.words();
    const canRetry = loading.canPress("Try again") || loading.canPress("Check connection");
    await leave();
    (seen.client as { clear(): void }).clear();

    api.routes.getMySchedule = () => bad("internal_error");
    const page = await open(ScheduleRoute);
    const failed = page.words();
    const oldKit = page.oldKit();
    api.routes.getMySchedule = () => bad("service_unavailable");
    await page.press("Try again");
    const offline = page.words();
    const before = api.asked("getMySchedule").length;
    schedule([job(11)]);
    await page.press("Check connection");

    expect(loadingWords).toContain("Loading your schedule…");
    expect(canRetry).toBe(false);
    expect(failed).toContain("Your schedule didn't load");
    expect(offline).toContain("You're offline");
    expect(api.asked("getMySchedule")).toHaveLength(before + 1);
    expect(page.text()).toContain("Car lockout");
    expect(oldKit).toEqual([]);
  });

  it("Given no connection after a read, then the offline words show over the days", async () => {
    const page = await open(ScheduleRoute);
    api.routes.getMySchedule = () => bad("service_unavailable");

    // The timer of 15 s does not run in node: coming back to the app reads again too.
    await backToFront("app");

    const words = page.words();
    const offline = words.indexOf("You're offline");
    expect(offline).toBeGreaterThan(-1);
    expect(offline).toBeLessThan(words.indexOf("Today, Tue, Dec 15"));
    expect(words.join()).toContain("Car lockout");
    expect(page.canPress("Check connection")).toBe(true);
    expect(page.oldKit()).toEqual([]);
  });
});

describe("Permissions", () => {
  it("Given a person of business A only, then the settings and My schedule ask only for A, as before (My schedule)", async () => {
    await open(ScheduleRoute);

    const asked = api.asked("listNotificationSettings").map(({ query }) => query?.businessId);

    expect(new Set(asked)).toEqual(new Set([A]));
    // The API picks the businesses from the session: the phone names none.
    expect(api.asked("getMySchedule")[0]).toEqual({ query: {} });
  });

  it("Given another person signs in on the same phone, then nothing of the last one shows on Account, Notifications or My schedule (My schedule)", async () => {
    const mine = await open(ScheduleRoute);
    const before = mine.text();
    const kept = [...seen.kept.values()].join();
    await leave();
    signInAs(TOM);
    // With no network the phone would show a saved copy: it must not be Dani's.
    api.routes.getMySchedule = () => bad("service_unavailable");

    const page = await open(ScheduleRoute);

    expect(before).toContain("12 Oak St");
    expect(kept).toContain("12 Oak St");
    expect(page.text()).not.toMatch(/Car lockout|12 Oak St|Bright Home/);
    expect([...seen.kept.values()].join()).not.toContain("12 Oak St");
  });
});

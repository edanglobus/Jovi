// My schedule in the new look on its real route (B949). Spec: agent-os/specs/2026-12-28-1400-servlex-look
import type { MySchedule, NotificationSetting, ScheduleJob } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bad, fakeRoutes, good, leave, open, seen, start } from "../../../test/screen.fake";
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
vi.mock("../appearance", () => ({ useIsNewLook: () => true, usePageBackground: () => undefined }));
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("expo-linking", async () => (await import("../../../test/screen.fake")).expoLinking());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("expo-file-system", async () =>
  (await import("../../../test/screen.fake")).expoFileSystem(),
);
vi.mock("expo-sharing", async () => (await import("../../../test/screen.fake")).expoSharing());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../brand", () => ({ AppLogo: "AppLogo", Mascot: "Mascot", ThingCard: "ThingCard" }));
// Its door also exports screens; the route needs only where a job opens.
vi.mock("../tech-job", async () => vi.importActual<object>("../tech-job/routes"));

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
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

describe("My schedule in the new look", () => {
  it("Given jobs today and tomorrow, then the week's count, seven days, and each day's rows; a row opens its job", async () => {
    schedule([job(11), job(13, TOMORROW)]);

    const page = await open(ScheduleRoute);

    expect(page.words()).toContain("2 jobs this week");
    expect(page.parts("StepGroup").map(({ title, end }) => [title, end])).toEqual([
      ["Today", "1 job"],
      ["Tomorrow", "1 job"],
    ]);
    expect(page.canPress("Wednesday, December 16, 1 job")).toBe(true);
    expect(page.text()).toContain("A reminder comes 30 minutes before each job.");
    const [row] = page.parts("JobRow");
    (row as { onPress: () => void }).onPress();
    expect(seen.router.push.mock.calls).toEqual([
      [{ pathname: "/job/[jobId]", params: { jobId: idOf(11), businessId: A } }],
    ]);
  });

  it("Given a free day is pressed, then it gets its place and says so", async () => {
    const page = await open(ScheduleRoute);

    await page.press("Friday, December 18, Nothing booked");

    expect(page.parts("StepGroup").map(({ title }) => title)).toEqual(["Today", "Friday"]);
    expect(page.parts("GapRow").map(({ text }) => text)).toEqual(["Nothing booked"]);
  });

  it("Given two businesses, then All and their names; one picked shows only its jobs", async () => {
    schedule([job(11), job(12, { ...TOMORROW, businessId: B })], [HOME, FAST]);
    const page = await open(ScheduleRoute);
    const chips = page.chips();

    await page.pick("Fast Fix");

    expect(chips).toEqual(["All", "Bright Home", "Fast Fix"]);
    expect(page.words()).toContain("1 job this week");
    expect(page.parts("JobRow")).toHaveLength(1);
  });

  it("Given nothing booked, then the card with a picture", async () => {
    schedule([]);
    const page = await open(ScheduleRoute);
    expect(page.parts("ThingCard").map(({ title }) => title)).toEqual([
      "Nothing booked for these days",
    ]);
    expect(page.text()).not.toContain("0 jobs");
  });

  it("Given it can't be read, then it says so, with Try again", async () => {
    api.routes.getMySchedule = () => bad("internal_error");
    const page = await open(ScheduleRoute);
    expect(page.words()).toContain("This one is on us");
    expect(page.canPress("Try again")).toBe(true);
  });
});

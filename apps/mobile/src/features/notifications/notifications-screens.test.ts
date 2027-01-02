// Spec: agent-os/specs/2026-12-24-0642-phone-last-screens-v4 (B354), "Notifications" and "Permissions": the
// inbox, its settings and "Don't miss a job", on the real routes.
import {
  type ListedNotification,
  type NotificationSetting,
  type NotificationSwitch,
  permissionKeys,
} from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
  held,
  leave,
  never,
  open,
  type Page,
  seen,
  settle,
  signInAs,
  start,
} from "../../../test/screen.fake";
import InboxRoute from "../../app/notifications/index";
import PermissionRoute from "../../app/notifications/permission";
import SettingsRoute from "../../app/notifications/settings";
import { expoPushDevice } from "./expo-push-device";
import type { FakePushDevice } from "./fake-push-device";

vi.mock("expo-status-bar", () => ({ StatusBar: "StatusBar" }));
vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
const look = vi.hoisted(() => ({ isNew: false }));
vi.mock("../appearance", () => ({
  useIsNewLook: () => look.isNew,
  usePageBackground: () => undefined,
}));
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
vi.mock("./expo-push-device", async () => {
  const phone = (await import("./fake-push-device")).fakePushDevice();
  return { expoPushDevice: () => phone };
});

const phone = expoPushDevice() as FakePushDevice;
const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const EXPORT = "0193b6a0-7c00-7000-8000-0000000000e1";
const TOM = "0193b6a0-7c00-7000-8000-0000000000d2";
const NOW = "2026-12-24T18:30:00.000Z";
const AT = "2026-12-24T18:25:00.000Z";
/** The owner role holds every action of the catalog. */
const OWNER = [...permissionKeys];
const TECH = ["job.accept"];
const HEAR = "You hear from us when";

const idOf = (n: number) => `0193b6a0-7c00-7000-8000-${String(n).padStart(12, "0")}`;
const notice = (n: number, parts: Partial<ListedNotification> = {}): ListedNotification => ({
  id: idOf(n),
  businessId: A,
  category: "job_offer",
  jobId: JOB,
  createdAt: AT,
  readAt: null,
  businessName: "Bright Home",
  jobTitle: "Lockout",
  jobNumber: null,
  amountCents: null,
  exportId: null,
  addedJob: null,
  ...parts,
});
const READ = { readAt: AT };
/** The inbox shows times in the phone's own zone. */
const TIME = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" })
  .format(new Date(AT))
  .replace(/\s/g, " ");

const setting = (
  category: NotificationSwitch,
  parts: Partial<NotificationSetting> = {},
): NotificationSetting => ({ category, audience: "tech", enabled: true, locked: false, ...parts });

let api: ReturnType<typeof fakeRoutes>;
const list = (items: ListedNotification[], nextCursor: string | null = null) => {
  api.routes.listNotifications = () => good({ items, nextCursor });
};

beforeEach(async () => {
  await start(NOW);
  seen.businesses = { [A]: TECH };
  look.isNew = false;
  Object.assign(phone, { permission: "granted", answer: "granted", asked: 0 });
  api = fakeRoutes({
    listNotifications: () => good({ items: [], nextCursor: null }),
    readNotification: () => good(undefined),
    registerPushToken: () => good(undefined),
    listNotificationSettings: () =>
      good({
        settings: [setting("job_offer", { locked: true }), setting("job_reminder")],
      }),
  });
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("the list", () => {
  it('Given a notification not read yet, then its row has "New", its title, and a line with the job and the time; given a read one, then no "New"', async () => {
    list([notice(1), notice(2, { ...READ, category: "job_changed" })]);

    const inbox = await open(InboxRoute);

    expect(inbox.rows()).toEqual([
      { title: "You have a new job offer", line: `Lockout, ${TIME}`, end: "New" },
      {
        title: "New, changed or canceled job",
        line: `Lockout, ${TIME}`,
        end: undefined,
      },
    ]);
  });

  // Spec: agent-os/specs/2027-01-01-2030-qa-new-look (B993)
  it("Given notices about my jobs that say what happened, then each title is that", async () => {
    list([
      notice(1, { category: "job_changed", jobChange: "assigned" }),
      notice(2, { category: "job_changed", jobChange: "moved", jobTitle: null }),
      notice(3, { category: "job_changed", jobChange: "canceled" }),
      notice(4, { category: "job_changed", jobChange: "changed" }),
    ]);

    const inbox = await open(InboxRoute);

    expect(inbox.rows().map((row) => row.title)).toEqual([
      "You have a new job",
      "A job was taken off your list",
      "Your job was canceled",
      "Your job changed",
    ]);
  });

  it("Given a row, when pressed, then it is marked read and opens the same page as before; given a saved export, then its file", async () => {
    list([notice(1), notice(2, { category: "export_ready", jobId: null, exportId: EXPORT })]);
    api.routes.getExport = () =>
      good({
        export: {
          id: EXPORT,
          businessId: A,
          state: "ready",
          jobs: 2480,
          createdAt: AT,
          readyAt: AT,
          expiresAt: null,
        },
        link: { url: "https://files.example.com/jobs.xlsx" },
      });
    const inbox = await open(InboxRoute);

    await inbox.press("You have a new job offer");
    await inbox.press("Your Excel file is ready");

    expect(api.asked("readNotification").map(({ params }) => params?.notificationId)).toEqual([
      idOf(1),
      idOf(2),
    ]);
    expect(seen.router.push.mock.calls).toEqual([
      [{ pathname: "/offer/[jobId]", params: { jobId: JOB, businessId: A } }],
    ]);
    expect(seen.share).toHaveBeenCalledTimes(1);
  });

  it("Given a read row that opens nothing, then it is no button and has no chevron", async () => {
    const nothing = { category: "new_device_login", jobId: null, jobTitle: null } as const;
    list([notice(1, { ...nothing, ...READ }), notice(2, READ)]);

    const inbox = await open(InboxRoute);

    // A ListRow draws its chevron only with an `onPress`.
    expect(inbox.row("New log in on another device")).toBeDefined();
    expect(inbox.canPress("New log in on another device")).toBe(false);
    expect(inbox.canPress("You have a new job offer")).toBe(true);
  });

  it("Given 60 notifications, then each is its own item of the list, in one card, and the end of the list asks for the next page", async () => {
    const items = [...Array(60).keys()].map((n) => notice(n + 1));
    api.routes.listNotifications = ({ query }) =>
      query?.cursor
        ? good({ items: [notice(61)], nextCursor: null })
        : good({ items, nextCursor: "page-2" });
    const inbox = await open(InboxRoute);
    const drawn = inbox.listItems();
    const parts = inbox.parts("CardPart");
    const cursors = () =>
      api.asked("listNotifications").flatMap(({ query }) => query?.cursor ?? []);
    const early = cursors();

    inbox.scrollToEnd();
    await settle();

    expect(drawn).toBe(60);
    expect(early).toEqual([]);
    expect(new Set(cursors())).toEqual(new Set(["page-2"]));
    expect(inbox.listItems()).toBe(61);
    expect(parts).toHaveLength(60);
    expect(parts.flatMap(({ isFirst }, i) => (isFirst ? [i] : []))).toEqual([0]);
    expect(parts.flatMap(({ isLast }, i) => (isLast ? [i] : []))).toEqual([59]);
  });
});

// B707. Spec: agent-os/specs/2026-12-26-2141-phone-open-job-notice
describe("the added job notice", () => {
  const PLAIN = `Lockout, Bright Home, ${TIME}`;
  const WARNED = `${PLAIN}, This customer already has an open job`;
  const added = (
    n: number,
    customerHasOpenJob: boolean,
    parts: Partial<ListedNotification> = {},
  ): ListedNotification =>
    notice(n, {
      category: "job_added",
      addedJob: { techName: "Dani Reyes", startsAt: NOW, customerHasOpenJob },
      ...parts,
    });
  const linesOf = (page: Page) => page.rows().map(({ line }) => line);

  beforeEach(() => {
    seen.businesses = { [A]: OWNER, [B]: OWNER };
  });

  it('Given a `job_added` notice whose customer had another open job, when the inbox shows it, then its line is the job, the business, the time and "This customer already has an open job"', async () => {
    list([added(1, true)]);

    const inbox = await open(InboxRoute);

    expect(linesOf(inbox)).toEqual([WARNED]);
  });

  // The next two also list a warned row, so a phone that never warns can't pass them.
  it("Given a `job_added` notice whose customer had no other open job, then its line is only the job, the business and the time", async () => {
    list([added(1, false), added(2, true)]);

    const inbox = await open(InboxRoute);

    expect(linesOf(inbox)).toEqual([PLAIN, WARNED]);
  });

  it("Given a `job_added` notice with no `addedJob` (the person may not see every job there), then its line is only the job, the business and the time", async () => {
    list([added(1, true, { addedJob: null }), added(2, true)]);

    const inbox = await open(InboxRoute);

    expect(linesOf(inbox)).toEqual([PLAIN, WARNED]);
  });

  it("Given `job_added` notices of business A and B, and only B's customer had an open job, then only B's row says so", async () => {
    list([added(1, false), added(2, true, { businessId: B, businessName: "Key Pro" })]);

    const inbox = await open(InboxRoute);

    expect(linesOf(inbox)).toEqual([
      PLAIN,
      `Lockout, Key Pro, ${TIME}, This customer already has an open job`,
    ]);
  });
});

describe("nothing yet", () => {
  const rowsAfter = (page: Page, titles: string[]) =>
    page.words().filter((word) => titles.includes(word));
  const ALL_JOBS_ROWS = ["A tech takes a job", "A job is closed", "A tech gives a job back"];
  const TECH_ROWS = ["You get a job offer", "A job changes"];
  const ALL = [...ALL_JOBS_ROWS, ...TECH_ROWS];

  it('Given an owner, who holds every permission, with no notifications, then "Nothing new" and "You hear from us when" show with a tech takes a job, a job is closed, a tech gives a job back, you get a job offer and a job changes, and nothing about a week', async () => {
    seen.businesses = { [A]: OWNER };

    const inbox = await open(InboxRoute);

    expect(inbox.words()).toContain("Nothing new");
    expect(inbox.words()).toContain(HEAR);
    expect(rowsAfter(inbox, ALL)).toEqual(ALL);
    expect(inbox.reads("A tech takes a job", "Or nobody does in time, so you can send it on")).toBe(
      true,
    );
    expect(inbox.text()).toMatch(/A job is closed \| With the amount/);
    expect(inbox.reads("A tech gives a job back", "So you can send it to someone else")).toBe(true);
    expect(inbox.text()).not.toMatch(/week/i);
  });

  it("Given a tech with no notifications, then the card says only you get a job offer and a job changes; given an owner of one business who is a tech in another, then all five, each once", async () => {
    const tech = await open(InboxRoute);
    const techRows = rowsAfter(tech, ALL);
    const lines = [
      tech.reads("You get a job offer", "Accept it or pass"),
      tech.reads("A job changes", "Or is canceled"),
    ];
    await leave();
    seen.businesses = { [A]: OWNER, [B]: TECH };

    const both = await open(InboxRoute);

    expect(techRows).toEqual(TECH_ROWS);
    expect(lines).toEqual([true, true]);
    expect(tech.text()).not.toMatch(/week/i);
    expect(rowsAfter(both, ALL)).toEqual(ALL);
  });

  // B584. Spec: agent-os/specs/2026-12-24-0925-owner-notices-open-job
  it('Given someone with `job.assign` but not `job.view_all`, when nothing is in the inbox, then "A tech takes a job" and "A tech gives a job back" show, and not "A job is closed"', async () => {
    seen.businesses = { [A]: ["job.assign"] };

    const inbox = await open(InboxRoute);

    expect(rowsAfter(inbox, ALL)).toEqual(["A tech takes a job", "A tech gives a job back"]);
  });

  it('Given someone with `job.view_all` but not `job.assign`, when nothing is in the inbox, then of the owner rows only "A job is closed" shows', async () => {
    seen.businesses = { [A]: ["job.view_all"] };

    const inbox = await open(InboxRoute);

    expect(rowsAfter(inbox, ALL)).toEqual(["A job is closed"]);
    expect(inbox.text()).not.toMatch(/amount/i);
  });

  it('Given `job.view_all` in one business and `balance.view_all` only in another, when nothing is in the inbox, then "A job is closed" says nothing about an amount; with both in one business it does', async () => {
    seen.businesses = { [A]: ["job.view_all"], [B]: ["balance.view_all"] };
    const apart = (await open(InboxRoute)).text();
    await leave();
    seen.businesses = { [A]: ["job.view_all", "balance.view_all"] };

    const together = await open(InboxRoute);

    expect(apart).toContain("A job is closed");
    expect(apart).not.toMatch(/amount/i);
    expect(together.reads("A job is closed", "With the amount the customer paid")).toBe(true);
  });

  it('Given no notifications, when "Choose what you hear about" is pressed, then the settings open', async () => {
    const inbox = await open(InboxRoute);

    await inbox.press("Choose what you hear about");

    expect(seen.router.push.mock.calls).toEqual([["/notifications/settings"]]);

    // With neither right there is nothing to choose.
    await leave();
    seen.businesses = { [A]: [] };
    const nobody = await open(InboxRoute);
    expect(nobody.words()).toContain("Nothing new");
    expect(nobody.words()).not.toContain(HEAR);
    expect(nobody.canPress("Choose what you hear about")).toBe(false);
  });
});

describe("states", () => {
  it.each([
    ["the inbox", InboxRoute, "listNotifications"],
    ["the settings", SettingsRoute, "listNotificationSettings"],
  ])(
    "Given loading, failed or no connection, then its words show, with Try again for the last two, which asks again (%s)",
    async (_name, route, id) => {
      const answer = api.routes[id] as () => unknown;
      api.routes[id] = never;
      const loading = await open(route);
      const words = loading.words();
      const canRetry = loading.canPress("Try again");
      await leave();
      (seen.client as { clear(): void }).clear();

      api.routes[id] = () => bad("internal_error");
      const failed = await open(route);
      const failedWords = failed.words();
      const kits = failed.oldKit();
      api.routes[id] = () => bad("service_unavailable");
      await failed.press("Try again");
      const offlineWords = failed.words();
      const before = api.asked(id).length;
      api.routes[id] = answer;
      await failed.press("Try again");

      expect(words).toContain("Loading notifications…");
      expect(canRetry).toBe(false);
      expect(failedWords).toContain("We couldn't load your notifications.");
      expect(offlineWords).toContain(
        "No connection. Your notifications show when you're back online.",
      );
      expect(api.asked(id).length).toBe(before + 1);
      expect(failed.canPress("Try again")).toBe(false);
      expect(kits).toEqual([]);
    },
  );
});

describe("the settings", () => {
  it('Given the settings, then each switch shows its state, a locked one is on, can\'t change and says "Always on", and a change that fails goes back with its line', async () => {
    api.routes.listNotificationSettings = () =>
      good({
        settings: [
          setting("job_offer", { locked: true, enabled: false }),
          setting("job_reminder"),
          setting("week_closed", { enabled: false }),
        ],
      });
    api.routes.setNotificationSetting = () => bad("internal_error");
    const settings = await open(SettingsRoute);
    const shown = settings.switches();

    await settings.toggle("Your next job is coming up", false);

    expect(shown).toEqual([
      { label: "A job is offered to you", on: true, disabled: true },
      { label: "Your next job is coming up", on: true, disabled: false },
      { label: "You were settled up", on: false, disabled: false },
    ]);
    expect(settings.reads("A job is offered to you", "Always on")).toBe(true);
    expect(api.asked("setNotificationSetting")).toEqual([
      { params: { category: "job_reminder" }, body: { businessId: A, enabled: false } },
    ]);
    expect(settings.switches()).toEqual(shown);
    expect(settings.words()).toContain("Not saved. Try again.");
    expect(settings.has("GroupCard")).toBe(true);
  });

  it("Given two businesses, then the chips switch between their settings; given one, then no chips", async () => {
    seen.businesses = { [A]: TECH, [B]: TECH };
    api.routes.listNotificationSettings = ({ query }) =>
      good({ settings: [setting(query?.businessId === A ? "job_reminder" : "week_closed")] });
    const two = await open(SettingsRoute);
    const chips = two.chips();
    const first = two.switches().map(({ label }) => label);

    await two.pick("Business 2");

    expect(chips).toEqual(["Business 1", "Business 2"]);
    expect(first).toEqual(["Your next job is coming up"]);
    expect(two.switches().map(({ label }) => label)).toEqual(["You were settled up"]);
    await leave();
    seen.businesses = { [A]: TECH };
    expect((await open(SettingsRoute)).chips()).toEqual([]);
  });
});

// B584. Spec: agent-os/specs/2026-12-24-0925-owner-notices-open-job
describe("refused reads", () => {
  const FAILED = "We couldn't load your notifications.";
  const REFUSALS = [
    ["permission_denied", 403],
    ["not_found", 404],
  ] as const;
  const readAgain = async () => {
    await (seen.client as { invalidateQueries(): Promise<void> }).invalidateQueries();
    await settle();
  };

  it.each(REFUSALS)(
    "Given the inbox shows rows, when a re-read answers 403 or 404, then the rows are gone and the failed words show with Try again (%s)",
    async (code, status) => {
      list([notice(1)]);
      const inbox = await open(InboxRoute);
      const before = inbox.rows().length;
      api.routes.listNotifications = () => bad(code, status);

      await readAgain();

      expect(before).toBe(1);
      expect(inbox.text()).not.toContain("Lockout");
      expect(inbox.words()).toContain(FAILED);
      expect(inbox.canPress("Try again")).toBe(true);
    },
  );

  it("Given a refused inbox, when the next read gets no answer, then the old rows do not come back", async () => {
    list([notice(1)]);
    const inbox = await open(InboxRoute);
    api.routes.listNotifications = () => bad("permission_denied", 403);
    await readAgain();
    api.routes.listNotifications = () => bad("service_unavailable");

    await inbox.press("Try again");
    const offline = inbox.text();
    list([notice(2, { jobTitle: "Rekey" })]);
    await inbox.press("Try again");

    expect(offline).not.toContain("Lockout");
    expect(offline).toContain("Try again");
    expect(inbox.rows().map(({ line }) => line)).toEqual([`Rekey, ${TIME}`]);
  });

  it.each(REFUSALS)(
    "Given two pages of rows, when the second page answers 403 or 404, then no row shows and no further page is asked (%s)",
    async (code, status) => {
      api.routes.listNotifications = ({ query }) =>
        query?.cursor
          ? bad(code, status)
          : good({ items: [notice(1), notice(2)], nextCursor: "page-2" });
      const inbox = await open(InboxRoute);
      const before = inbox.rows().length;
      inbox.scrollToEnd();
      await settle();
      const asked = api.asked("listNotifications").length;

      inbox.scrollToEnd();
      await settle();

      expect(before).toBe(2);
      expect(inbox.rows()).toEqual([]);
      expect(inbox.words()).toContain(FAILED);
      expect(api.asked("listNotifications")).toHaveLength(asked);
    },
  );

  it.each(REFUSALS)(
    "Given the settings show switches, when a re-read answers 403 or 404, then the switches are gone and the failed words show with Try again (%s)",
    async (code, status) => {
      const settings = await open(SettingsRoute);
      const before = settings.switches().length;
      api.routes.listNotificationSettings = () => bad(code, status);

      await readAgain();

      expect(before).toBe(2);
      expect(settings.switches()).toEqual([]);
      expect(settings.words()).toContain(FAILED);
      expect(settings.canPress("Try again")).toBe(true);
    },
  );

  it.each([
    ["saved", good({ setting: setting("job_reminder", { enabled: false }) })],
    ["not saved", bad("internal_error", 500)],
  ])(
    "Given a switch is being saved, when a re-read is refused before the save answers, then the switches do not come back (%s)",
    async (_name, answer) => {
      const save = held();
      api.routes.setNotificationSetting = save.route;
      const settings = await open(SettingsRoute);
      await settings.toggle("Your next job is coming up", false);
      api.routes.listNotificationSettings = () => bad("permission_denied", 403);
      await readAgain();
      const refused = settings.switches();

      save.answer(answer);
      await settle();

      expect(refused).toEqual([]);
      expect(settings.switches()).toEqual([]);
      expect(settings.words()).toContain(FAILED);
    },
  );

  // Holds before B584 too: a guard.
  it.each([
    ["500", bad("internal_error", 500)],
    ["no connection", bad("service_unavailable")],
  ])(
    "Given rows or switches, when a re-read fails with 500 or no connection, then they stay (%s)",
    async (_name, answer) => {
      list([notice(1)]);
      const inbox = await open(InboxRoute);
      const settings = await open(SettingsRoute);
      api.routes.listNotifications = () => answer;
      api.routes.listNotificationSettings = () => answer;

      await readAgain();

      expect(inbox.rows()).toHaveLength(1);
      expect(settings.switches()).toHaveLength(2);
    },
  );
});

describe("the phone's permission", () => {
  it.each([
    ["the inbox", InboxRoute],
    ["the settings", SettingsRoute],
  ])(
    "Given notifications are off on the phone, then the row's button opens the phone's settings; given never asked, then it opens \"Don't miss a job\" (%s)",
    async (_name, route) => {
      phone.permission = "denied";
      const off = await open(route);
      const words = off.words();
      const icons = off.icons();
      const oldKit = off.oldKit();
      await off.press("Open settings");
      const pushed = seen.router.push.mock.calls.length;
      await leave();

      phone.permission = "undetermined";
      const never_ = await open(route);
      await never_.press("Turn on notifications");

      expect(words).toContain("Notifications are off");
      expect(words).toContain("Turn them on in your phone's settings to get new jobs.");
      expect(seen.openSettings).toHaveBeenCalledTimes(1);
      expect(pushed).toBe(0);
      expect(seen.router.push.mock.calls).toEqual([["/notifications/permission"]]);
      expect(phone.asked).toBe(0);
      expect(icons).toContain("bell");
      expect(oldKit).toEqual([]);
    },
  );

  it('Given "Don\'t miss a job", when "Turn on notifications" is pressed, then the phone is asked and the page closes; "Not now" closes it and asks nothing', async () => {
    phone.permission = "undetermined";
    const page = await open(PermissionRoute);
    const words = page.words();

    await page.press("Not now");
    const askedByNotNow = phone.asked;
    await page.press("Turn on notifications");

    expect(words).toEqual(
      expect.arrayContaining([
        "Don't miss a job",
        "Accept from the lock screen",
        "No need to open the app",
        "Only job alerts",
        "No ads, no marketing",
      ]),
    );
    expect(askedByNotNow).toBe(0);
    expect(phone.asked).toBe(1);
    expect(seen.router.back).toHaveBeenCalledTimes(2);
    expect(page.has("SheetPage")).toBe(true);
    expect(page.oldKit()).toEqual([]);
  });
});

describe("the way back", () => {
  it.each([
    ["the inbox", InboxRoute],
    ["the settings", SettingsRoute],
  ])(
    'Given a page opened with nothing behind it, when "‹ Settings" is pressed, then it opens (%s)',
    async (_name, route) => {
      seen.behind = false;
      const page = await open(route);

      await page.press("Settings");
      const alone = [...seen.router.replace.mock.calls];
      seen.behind = true;
      await page.press("Settings");

      expect(alone).toEqual([["/me"]]);
      expect(seen.router.replace).toHaveBeenCalledTimes(1);
      expect(seen.router.back).toHaveBeenCalledTimes(1);
    },
  );
});

describe("Permissions", () => {
  it("Given a person of business A only, then the settings and My schedule ask only for A, as before (the settings)", async () => {
    await open(SettingsRoute);

    const asked = api.asked("listNotificationSettings").map(({ query }) => query?.businessId);

    expect(new Set(asked)).toEqual(new Set([A]));
  });

  it("Given another person signs in on the same phone, then nothing of the last one shows on Account, Notifications or My schedule (Notifications)", async () => {
    list([notice(1)]);
    const mine = await open(InboxRoute);
    const before = mine.text();
    await leave();
    signInAs(TOM);
    // As `QueryProvider` does for a new person.
    (seen.client as { clear(): void }).clear();
    api.routes.listNotifications = never;

    const inbox = await open(InboxRoute);

    expect(before).toContain("Lockout");
    expect(inbox.text()).not.toMatch(/Lockout|Bright Home/);
  });
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look ("Me and settings on the phone", B935).
describe("the new look", () => {
  it("Given notices, then each says its line with commas and a new one is read as Unread; Mark all read marks only the new ones", async () => {
    look.isNew = true;
    list([notice(1), notice(2, { ...READ, category: "job_changed" })]);
    const inbox = await open(InboxRoute);

    expect(inbox.parts("CardPart").map(({ title }) => title)).toEqual(["Today", undefined]);
    expect(inbox.row("You have a new job offer")).toMatchObject({
      line: `Lockout, ${TIME}`,
      icon: "briefcase",
      iconColor: "needsTech",
      news: { isNew: true, word: "Unread" },
    });
    await inbox.press("Mark all read");

    expect(api.asked("readNotification").map(({ params }) => params?.notificationId)).toEqual([
      idOf(1),
    ]);
  });

  it("Given Mark all read and one of them does not go through, then the page says some are still new", async () => {
    look.isNew = true;
    list([notice(1), notice(2)]);
    api.routes.readNotification = ({ params }) => {
      if (params?.notificationId === idOf(2)) throw new Error("offline");
      return good({});
    };
    const inbox = await open(InboxRoute);
    const before = inbox.text();

    await inbox.press("Mark all read");

    expect(before).not.toContain("Some are still new");
    expect(inbox.text()).toContain("Some are still new. Check your connection and try again.");
  });

  it("Given nothing new, then Mark all read isn't there", async () => {
    look.isNew = true;
    list([notice(1, READ)]);

    expect((await open(InboxRoute)).words()).not.toContain("Mark all read");
  });
});

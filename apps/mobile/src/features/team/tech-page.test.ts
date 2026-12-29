// Spec: agent-os/specs/2026-12-26-0100-team-notes-days-off (B624): one tech's page, at its own route.
// Now is 9:00 PM, Tuesday Dec 22 2026 in Chicago, already Dec 23 in UTC.
import type { TimeOff } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bad, fakeRoutes, good, leave, open, seen, settle, start } from "../../../test/screen.fake";
import TeamRoute from "../../app/team/[businessId]";
import TechRoute from "../../app/team/tech/[userId]";
import { avi, BUSINESS, dani, mike, NOW, ZONE } from "./fake-team";

vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
// Their doors bring screens, which don't load in node.
vi.mock("./components/NewTech", () => ({ NewTech: () => null }));
vi.mock("./components/NewTeam", () => ({ NewTeam: () => null }));
vi.mock("../board", () => ({ useBoards: () => [] }));
vi.mock("../money", () => ({ useTechMoney: () => null }));
vi.mock("../tech-job", () => ({ jobRoute: () => "/job" }));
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
vi.mock("expo-linking", async () => (await import("../../../test/screen.fake")).expoLinking());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../picker-field", async () => (await import("../../../test/screen.fake")).pickerField());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());

const NOTE = "Has the van";
let members: (typeof dani)[];
let timeOff: TimeOff[];
let api: ReturnType<typeof fakeRoutes>;

const days = (firstDay: string, lastDay: string, userId = dani.userId): TimeOff => ({
  id: "0193b6a0-7c00-7000-8000-0000000000e1",
  userId,
  firstDay,
  lastDay,
});
const openTech = () => open(TechRoute, { userId: dani.userId, businessId: BUSINESS });

beforeEach(async () => {
  await start(NOW.toISOString());
  seen.businesses = { [BUSINESS]: ["team.manage", "job.view_all"] };
  members = [avi, dani, mike];
  timeOff = [];
  const change = (parts: object) => {
    members = members.map((one) => (one.userId === dani.userId ? { ...one, ...parts } : one));
    return good({ member: { businessId: BUSINESS, userId: dani.userId, ...parts } });
  };
  api = fakeRoutes({
    listMembers: () => good({ members }),
    listInvites: () => good({ invites: [] }),
    listMyBusinesses: () => good({ businesses: [{ id: BUSINESS, name: "Bright" }] }),
    getBusinessSplit: () => good({ split: { defaultTechPercent: 35 } }),
    getBusinessTimeZone: () => good({ timeZone: ZONE }),
    listTimeOff: () => good({ timeOff }),
    addTimeOff: ({ body }) => {
      timeOff = [...timeOff, body as TimeOff];
      return good({ timeOff: body });
    },
    removeTimeOff: ({ params }) => {
      timeOff = timeOff.filter(({ id }) => id !== params?.timeOffId);
      return good(undefined);
    },
    setMemberPercent: ({ body }) => change({ techPercent: body?.techPercent }),
    setMemberNotes: ({ body }) => change({ notes: body?.notes }),
  });
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

/** The big buttons under who and where: their labels, and a press of one. */
const quick = (page: Awaited<ReturnType<typeof openTech>>) =>
  page
    .parts("QuickActions")
    .flatMap((part) => part.actions as { label: string; onPress(): void }[]);
const pressQuick = async (page: Awaited<ReturnType<typeof openTech>>, label: string) => {
  quick(page)
    .find((one) => one.label === label)
    ?.onPress();
  await settle();
};

describe("Team on the phone", () => {
  it("Given a tech who is off today, then their row says until when, and a press opens their page", async () => {
    timeOff = [days("2026-12-22", "2026-12-28"), days("2026-12-23", "2026-12-24", mike.userId)];

    const page = await open(TeamRoute, { businessId: BUSINESS });
    await page.press("Dani Reyes");

    expect(page.row("Dani Reyes")?.line).toBe("Off through Dec 28");
    expect(page.row("Mike Tan")?.line).toBe("512-555-0178");
    expect(seen.router.push).toHaveBeenCalledWith(
      `/team/tech/${dani.userId}?businessId=${BUSINESS}`,
    );
  });
});

describe("a tech's page", () => {
  it("Given a custom share and notes, when Save is pressed, then both are sent once and the page closes", async () => {
    const page = await openTech();
    const share = () => page.parts("ShareChoices")[0] as Record<string, (value: unknown) => void>;
    share().onPick?.("custom");
    await page.type("Private notes", NOTE);
    share().onStep?.(1);
    await page.type("Private notes", `${NOTE}.`);
    await page.press("Save");

    expect(api.asked("setMemberPercent").map(({ body }) => body)).toEqual([
      { businessId: BUSINESS, userId: dani.userId, techPercent: 36 },
    ]);
    expect(api.asked("setMemberNotes").map(({ body }) => body?.notes)).toEqual([`${NOTE}.`]);
    expect(seen.router.back).toHaveBeenCalledTimes(1);
  });

  // Spec: agent-os/specs/2026-12-27-2300-people-and-my-time
  it("Given a tech with a phone, when Call and Text are pressed, then the phone's own apps open; with no phone there are none", async () => {
    const page = await openTech();
    await pressQuick(page, "Call");
    await pressQuick(page, "Text");

    expect(seen.openUrl.mock.calls.map(([url]) => String(url).split(":")[0])).toEqual([
      "tel",
      "sms",
    ]);
    await leave();
    members = members.map((one) => ({ ...one, phone: null }));
    const none = await openTech();
    expect(none.words()).toContain("Dani Reyes");
    expect(quick(none)).toEqual([]);
  });

  it("Given someone who sees every balance, when Money with Dani is pressed, then it opens; someone else has no such row", async () => {
    const without = (await openTech()).canPress("Money with Dani");
    await leave();
    seen.businesses = { [BUSINESS]: ["team.manage", "job.view_all", "balance.view_all"] };
    const page = await openTech();
    await page.press("Money with Dani");

    expect(without).toBe(false);
    expect(seen.router.push).toHaveBeenCalledWith(`/balances/${BUSINESS}/${dani.userId}`);
  });

  it("Given nothing changed, then Save is off", async () => {
    const page = await openTech();
    await page.press("Save");

    expect(page.words()).toContain("Dani Reyes");
    expect(api.asked("setMemberPercent")).toEqual([]);
    expect(api.asked("setMemberNotes")).toEqual([]);
  });

  it("Given the save fails, then the page says so and what was typed stays", async () => {
    api.routes.setMemberNotes = () => bad("internal_error");
    const page = await openTech();
    await page.type("Private notes", NOTE);
    await page.press("Save");

    expect(page.words()).toContain("That didn't save. Try again.");
    expect(page.field("Private notes")?.value).toBe(NOTE);
    expect(seen.router.back).not.toHaveBeenCalled();
  });

  it("Given the share is saved and the notes fail, when the share goes back and Save is pressed, then the share is sent again", async () => {
    api.routes.setMemberNotes = () => bad("internal_error");
    const page = await openTech();
    const pick = (to: string) =>
      (page.parts("ShareChoices")[0] as Record<string, (value: string) => void>).onPick?.(to);
    pick("custom");
    await page.type("Private notes", NOTE);
    await page.press("Save");
    pick("follow");
    await page.type("Private notes", NOTE);
    await page.press("Save");

    const sent = api.asked("setMemberPercent").map(({ body }) => body?.techPercent);
    expect(sent).toEqual([35, null]);
  });

  it("Given days off are being added, when Save is pressed, then the page stays with what was picked, and Save is off", async () => {
    const page = await openTech();
    await page.type("Private notes", NOTE);
    await page.press("Add");
    await page.type("First day off", "2026-12-28");
    await page.press("Save");
    await page.press("Save");

    expect(api.asked("setMemberNotes")).toHaveLength(1);
    expect(seen.router.back).not.toHaveBeenCalled();
    expect(page.field("First day off")?.value).toBe("Dec 28");
  });

  it("Given the business's time zone can't be read, then the days off say so, and Try again reads it", async () => {
    api.routes.getBusinessTimeZone = () => bad("internal_error");
    const page = await openTech();
    await vi.advanceTimersByTimeAsync(20_000);
    await page.type("Private notes", NOTE);
    const failed = page.words();
    api.routes.getBusinessTimeZone = () => good({ timeZone: ZONE });
    await page.press("Try again");

    expect(failed).toContain("Days off couldn't load.");
    expect(page.words()).toContain("No days off planned");
  });

  it("Given someone who can't see every job, then the page has no days off", async () => {
    seen.businesses = { [BUSINESS]: ["team.manage"] };
    const page = await openTech();

    expect(page.words()).toContain("Dani Reyes");
    expect(page.words()).not.toContain("days off");
    expect(api.asked("listTimeOff")).toEqual([]);
  });

  it("Given a save is refused, then no name or note is left on the page", async () => {
    api.routes.setMemberNotes = () => bad("permission_denied");
    const page = await openTech();
    await page.type("Private notes", NOTE);
    await page.press("Save");

    expect(page.text()).not.toMatch(/Dani|512-555|van/);
    expect(page.words()).toContain("The owner manages the team");
  });

  it("Given a first and a last day, when they are saved, then they are listed; when removed, then they are gone", async () => {
    const page = await openTech();
    const before = page.words();
    await page.press("Add");
    await page.type("First day off", "2026-12-28");
    const followed = page.field("Last day off")?.value;
    await page.type("Last day off", "2027-01-02");
    await page.press("Save days off");
    const listed = page.row("Dec 28 to Jan 2");
    await page.press("Remove");

    expect(before).toContain("No days off planned");
    expect(followed).toBe("Dec 28");
    expect(api.asked("addTimeOff")[0]).toMatchObject({
      params: { businessId: BUSINESS },
      body: { userId: dani.userId, firstDay: "2026-12-28", lastDay: "2027-01-02" },
    });
    expect(listed).toBeDefined();
    expect(api.asked("removeTimeOff")).toHaveLength(1);
    expect(page.words()).toContain("No days off planned");
  });

  it("Given days that overlap, then a line says so and what was picked stays", async () => {
    api.routes.addTimeOff = () => bad("time_off_overlaps", 409);
    const page = await openTech();
    await page.press("Add");
    await page.type("First day off", "2026-12-28");
    await page.press("Save days off");

    expect(page.words()).toContain("Dani is already off on one of these days");
    expect(page.field("First day off")?.value).toBe("Dec 28");
  });

  it("Given the days off can't be read, then the page says so, the rest works, and Try again reads them", async () => {
    api.routes.listTimeOff = () => bad("internal_error");
    const page = await openTech();
    await vi.advanceTimersByTimeAsync(5_000);
    await page.type("Private notes", NOTE);
    const failed = page.words();
    api.routes.listTimeOff = () => good({ timeOff: [days("2026-12-22", "2026-12-28")] });
    await page.press("Try again");

    expect(failed).toContain("Days off couldn't load.");
    expect(page.words()).toContain("Dec 22 to Dec 28");
    expect(page.words()).toContain("Off now");
  });

  it("Given someone who doesn't manage the team, then nothing is asked", async () => {
    seen.businesses = { [BUSINESS]: ["job.view_all"] };
    const page = await openTech();

    expect(page.words()).toContain("The owner manages the team");
    expect(api.asked("listMembers")).toEqual([]);
  });
});

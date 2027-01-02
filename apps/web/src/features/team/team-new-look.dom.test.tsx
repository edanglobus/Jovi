// The web Team page in the new look (B915): the whole page in the shell; the API is a fake
// (test/people-api.fake.ts). 2:10 PM on Tuesday 2026-12-22 in Chicago.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Customers and Team on the web)
import type { Board, TodayTech } from "@jovi/shared";
import { onlineManager } from "@tanstack/react-query";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { board, boardJob } from "../../../test/board.fake";
import { ME } from "../../../test/close-job.fake";
import { waitingInvite } from "../../../test/invites.fake";
import {
  A,
  api,
  auth,
  DANI,
  dialog,
  failed,
  host,
  inDialog,
  MIKE,
  named,
  ok,
  section,
  sentTo,
  words,
} from "../../../test/jobs-page.fake";
import { pictureOf } from "../../../test/object-picture";
import {
  calm,
  confirm,
  EVERY,
  jobRows,
  member,
  mike,
  omarJob,
  openPage,
  pageRow,
  panelText,
  press,
  pressRow,
  searchFor,
  setUp,
  share,
  shownPart,
  shownTab,
  stepWord,
  tab,
  tabNames,
  tearDown,
  without,
  world,
} from "../../../test/people-panel.fake";

vi.mock("../../api", async () => (await import("../../../test/people-api.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/people-api.fake")).fakeAuth);
const look = vi.hoisted(() => ({ setting: "on" }));
vi.mock("../../config", () => ({ getConfig: () => ({ EXPO_PUBLIC_NEW_LOOK: look.setting }) }));

const START = "2026-12-22T19:45:00.000Z";
const theirs = (status: "accepted" | "on_the_way" | "arrived", techId: string, name: string) =>
  boardJob({ status, techId, techName: "Tech", customerName: name, scheduledAt: START });
const today = (id: string, parts: Partial<TodayTech> = {}): TodayTech => ({
  id,
  name: "Tech",
  phone: null,
  available: true,
  now: null,
  freeUntil: null,
  ...parts,
});
const answerBoard = (parts: Partial<Board>) => {
  api.answers.getBoard = () => ok(board({ day: "2026-12-22", ...parts }));
};
/** Dani is at Lucy Hale's; Mike should have been at Owen Clark's 25 minutes ago. */
function busyDay() {
  const lucy = theirs("arrived", DANI, "Lucy Hale");
  const owen = theirs("on_the_way", MIKE, "Owen Clark");
  answerBoard({
    openNow: [lucy, owen],
    techs: [
      today(DANI, { now: { job: lucy, start: START } }),
      today(MIKE, { now: { job: owen, start: START } }),
    ],
    needsYou: [{ reason: "late", job: owen, lateSince: START, techPhone: null }],
    needsYouCount: 1,
  });
}

beforeEach(() => {
  look.setting = "on";
  setUp();
});
afterEach(() => {
  vi.restoreAllMocks();
  onlineManager.setOnline(true);
  tearDown();
});

describe("the team", () => {
  // New job beside it is the blue one (B950).
  it.each([
    { setting: "on", isBlue: false },
    { setting: "off", isBlue: true },
  ])(
    "Given the new look is $setting, then Invite a tech is blue: $isBlue",
    async ({ setting, isBlue }) => {
      look.setting = setting;
      await openPage("/team");
      const invite = [...host.querySelectorAll("header button")].find(
        (one) => words(one) === "Invite a tech",
      );
      expect(invite?.classList.contains("bg-action-primary")).toBe(isBlue);
    },
  );

  it("Given the page opens, then its search is in its top (B952)", async () => {
    await openPage("/team");
    const top = host.querySelector("h1")?.closest("header");
    expect(top?.querySelector('input[type="search"]')).not.toBeNull();
  });

  it("Given techs at work, then each says where they are, with the step in its color, and late in red", async () => {
    busyDay();
    await openPage("/team");
    const at = (word: string) =>
      [...host.querySelectorAll("tbody span")].find((one) => words(one) === word);
    expect(at("At Lucy Hale's")?.className).toContain("step-arrived-text");
    expect(words(pageRow("Mike Tan"))).toContain("On the way to Owen Clark");
    expect(at("25 min late")?.className).toContain("status-danger");
    // Who is under the name, with the phone.
    expect(words(pageRow("Dani Reyes"))).toContain("512-555-0142");
    // What the table says today stays.
    expect(words(pageRow("Dani Reyes"))).toContain("40%");
    expect(words(pageRow("Dani Reyes"))).toContain("$412.45");
  });

  it("Given the day is read, then each row has the day's line and how many jobs; given it can't be, then no number (B958)", async () => {
    busyDay();
    const read = (jobs: object[]) =>
      ok({ timeZone: "America/Chicago", from: "2026-12-22", days: 1, techs: [], jobs });
    const job = (end: string) => ({
      id: `0193b6a0-7c00-7000-8000-0000000013${end}`,
      status: "accepted",
      urgent: false,
      techId: DANI,
      jobType: { name: "Rekey", icon: "key" },
      address: "",
      start: START,
      plannedStart: START,
      offeredTo: 0,
      techPhone: null,
      minutes: 60,
      customerName: null,
      quotedPriceCents: null,
      amountCents: null,
      lateSince: null,
    });
    api.answers.getCalendar = () => read([job("01"), job("02")]);
    await openPage("/team");
    await calm();
    const heads = [...host.querySelectorAll("thead th")].map((one) => words(one));
    expect(heads).toEqual(["Name", "Now", "Today, 24 hours", "Jobs today", "Share", "Balance"]);
    const jobsOf = (name: string) => words(pageRow(name)?.querySelectorAll("td")[3]);
    expect([jobsOf("Dani Reyes"), jobsOf("Mike Tan")]).toEqual(["2", "0"]);
    expect(pageRow("Dani Reyes")?.innerHTML.match(/bg-step-accepted/g)).toHaveLength(2);

    api.answers.getCalendar = () => failed("internal");
    await openPage("/team");
    expect(jobsOf("Dani Reyes")).toBe("");
  });

  it("Given a tech with a job later, one who is free and an owner who takes jobs, then the lines say so", async () => {
    answerBoard({
      techs: [today(DANI, { freeUntil: "2026-12-22T21:00:00.000Z" }), today(MIKE)],
    });
    await openPage("/team");
    expect(words(pageRow("Dani Reyes"))).toContain("Next at 3:00 PM");
    expect(words(pageRow("Mike Tan"))).toContain("Free now");
    expect(words(pageRow("Avi Cohen"))).toContain("Owner");
  });

  it("Given a tech at one job and late to the next, then the line names the one they are late to", async () => {
    const lucy = theirs("arrived", DANI, "Lucy Hale");
    const owen = theirs("accepted", DANI, "Owen Clark");
    answerBoard({
      openNow: [lucy, owen],
      techs: [today(DANI, { now: { job: lucy, start: START } })],
      needsYou: [{ reason: "late", job: owen, lateSince: START, techPhone: null }],
      needsYouCount: 1,
    });
    await openPage("/team");
    const row = words(pageRow("Dani Reyes"));
    expect(row).toContain("Late to Owen");
    // Once.
    expect(row.split("25 min late")).toHaveLength(2);
    expect(words(pageRow("Dani Reyes"))).not.toContain("Lucy");
  });

  it("Given no connection, then no line says where a tech was before", async () => {
    busyDay();
    await openPage("/team");
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    await act(async () => {
      onlineManager.setOnline(false);
      window.dispatchEvent(new Event("offline"));
    });
    await calm();
    expect(words(host)).not.toContain("Right now");
    expect(words(pageRow("Dani Reyes"))).toContain("512-555-0142");
  });

  it("Given only the owner, then the page asks for the first tech and does not say where the owner is", async () => {
    world.members[A] = (world.members[A] ?? []).filter(({ manages }) => manages);
    answerBoard({ techs: [today(ME)] });
    await openPage("/team");
    expect(words(pageRow("Avi Cohen"))).toContain("512-555-0100");
    expect(words(host)).toContain("Your first tech goes here");
    expect(pictureOf(host)).toBe("team");
    expect(words(host)).not.toContain("Right now");
    expect(words(host)).not.toContain("Free now");
  });

  it("Given a search with no match, a failed read or no access, then each shows as today's page does", async () => {
    await openPage("/team");
    await searchFor("Search name or phone", "zzz");
    expect(words(host)).toContain("zzz");
    expect(named(host, "Clear search")).toBeTruthy();
    world.fails.listMembers = "internal";
    await openPage("/team");
    expect(named(host, "Try again")).toBeTruthy();
    auth.businesses = { [A]: [] };
    await openPage("/team");
    expect(words(host)).not.toContain("Dani Reyes");
  });

  it("Given the board can't be read, then a line keeps the phone and nothing says it failed", async () => {
    api.answers.getBoard = () => failed("internal");
    await openPage("/team");
    expect(words(pageRow("Dani Reyes"))).toContain("512-555-0142");
    expect(words(host)).not.toContain("Right now");
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });

  it("Given no right to see every job, then the board is not asked", async () => {
    auth.businesses = { [A]: without("job.view_all") };
    await openPage("/team");
    expect(words(pageRow("Dani Reyes"))).toContain("512-555-0142");
    expect(api.sent.some(({ id }) => id === "getBoard")).toBe(false);
  });

  it("Given a tech who is off or turned off, then the line and the word say it", async () => {
    world.members[A] = [member(), { ...mike(), active: false }];
    world.timeOff = [
      {
        id: "0193b6a0-7c00-7000-8000-00000001222f",
        userId: DANI,
        firstDay: "2026-12-22",
        lastDay: "2026-12-28",
      },
    ];
    answerBoard({ techs: [today(DANI, { available: false, offUntil: "2026-12-28" })] });
    await openPage("/team");
    expect(words(pageRow("Dani Reyes")).match(/Dec 28/g)).toHaveLength(1);
    expect(words(pageRow("Mike Tan"))).toContain("Disabled");
  });

  it("Given a tech who is off with a job they still hold, then Off is said, until when, and not the job's step", async () => {
    world.timeOff = [
      {
        id: "0193b6a0-7c00-7000-8000-00000001222f",
        userId: DANI,
        firstDay: "2026-12-22",
        lastDay: "2026-12-28",
      },
    ];
    const job = theirs("accepted", DANI, "Owen Clark");
    answerBoard({
      openNow: [job],
      techs: [
        today(DANI, { now: { job, start: START }, available: false, offUntil: "2026-12-28" }),
        today(MIKE, { available: false }),
      ],
    });
    await openPage("/team");
    expect(words(pageRow("Dani Reyes"))).toContain("Due at Owen Clark");
    expect(words(pageRow("Dani Reyes"))).toContain("Dec 28");
    expect(stepWord("Accepted")).toBeUndefined();
    expect(words(pageRow("Mike Tan"))).toContain("Not taking jobs");
  });
});

describe("invites", () => {
  it("Given invites wait, then they stand under the team, with Send again for an expired one", async () => {
    waitingInvite({ name: "Jordan Lee" });
    waitingInvite({
      name: "Tom West",
      email: "tom@example.com",
      phone: null,
      channel: "email",
      sentAt: "2026-12-01T18:00:00.000Z",
      expiresAt: "2026-12-08T18:00:00.000Z",
    });
    await openPage("/team");
    const text = words(host);
    expect(text.indexOf("Waiting to join")).toBeGreaterThan(text.indexOf("Mike Tan"));
    expect(text.match(/Waiting to join/g)).toHaveLength(1);
    expect(words(pageRow("Jordan Lee"))).not.toContain("Send again");
    await press(pageRow("Tom West").querySelector<HTMLElement>("button:not([data-row-open])"));
    expect(panelText()).toContain("Tom West");
  });
});

describe("a tech", () => {
  it("Given one is opened, then Jobs shows today, Money the balance and the share, Days off and More the rest", async () => {
    world.jobs = [omarJob({ techId: DANI, techName: "Dani Reyes" })];
    await openPage("/team");
    await pressRow("Dani Reyes");
    expect(tabNames()).toEqual(["Jobs", "Money", "Days off", "More"]);
    expect(shownTab()).toBe("Jobs");
    expect(jobRows("Today")).toHaveLength(1);
    expect(stepWord("Accepted")?.className).toContain("step-accepted-text");
    await press(tab("Money"));
    expect(words(shownPart())).toContain("$412.45");
    expect(words(shownPart())).toContain("Tech share");
    await press(tab("Days off"));
    expect(words(shownPart())).toContain("Add days off");
    await press(tab("More"));
    expect(words(shownPart())).toContain("Private notes");
    expect(words(shownPart())).toContain("Turn off");
  });

  it("Given no job today, then Jobs says so", async () => {
    world.jobs = [];
    await openPage("/team");
    await pressRow("Dani Reyes");
    expect(words(shownPart())).toContain("No jobs today");
  });

  it("Given no right to see every job, then only Money and More are there", async () => {
    auth.businesses = { [A]: without("job.view_all") };
    await openPage("/team");
    await pressRow("Dani Reyes");
    expect(tabNames()).toEqual(["Money", "More"]);
    expect(shownTab()).toBe("Money");
  });

  it("Given a new share, when another tab is open, then it can still be saved", async () => {
    await openPage("/team");
    await pressRow("Dani Reyes");
    await press(tab("Money"));
    await share("Business default").press();
    await press(tab("Jobs"));
    expect(panelText()).toContain("Share not saved yet");
    await press(inDialog("Save share"));
    expect(sentTo("setMemberPercent")).toHaveLength(1);
  });

  it("Given a share that couldn't be saved from another tab, then the reason is over the tabs", async () => {
    world.fails.setMemberPercent = "internal";
    await openPage("/team");
    await pressRow("Dani Reyes");
    await press(tab("Money"));
    await share("Business default").press();
    await press(tab("Jobs"));
    await press(inDialog("Save share"));
    const alerts = [...(dialog()?.querySelectorAll('[role="alert"]') ?? [])];
    expect(alerts.map(words)).toEqual(["That didn't save. Try again."]);
    expect(alerts[0]?.closest('[role="tabpanel"]')).toBeNull();
  });

  it("Given Turn off and then Erase in More, when each is confirmed, then it is sent as today", async () => {
    auth.businesses = { [A]: [...EVERY, "team.erase"] };
    await openPage("/team");
    await pressRow("Dani Reyes");
    await press(tab("More"));
    await press(inDialog("Turn off"));
    await press(named(confirm() ?? document.createElement("p"), "Turn off"));
    expect(sentTo("disableMember")).toHaveLength(1);
    await press(inDialog("Erase Dani's data"));
    await press(named(confirm() ?? document.createElement("p"), "Erase for good"));
    expect(sentTo("eraseMember")).toHaveLength(1);
  });

  it("Given a note typed and not saved, when another tab is opened and closed, then it is still there", async () => {
    await openPage("/team");
    await pressRow("Dani Reyes");
    await press(tab("More"));
    const area = document.querySelector<HTMLTextAreaElement>('[name="notes"]');
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(
        area,
        "Has the van keys",
      );
      area?.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await calm();
    await press(tab("Money"));
    await press(tab("More"));
    expect(document.querySelector<HTMLTextAreaElement>('[name="notes"]')?.value).toBe(
      "Has the van keys",
    );
  });

  it("Given a turned off tech, then More has Turn back on, and the next tech starts on Jobs", async () => {
    world.members[A] = [member({ active: false }), mike()];
    await openPage("/team");
    await pressRow("Dani Reyes");
    await press(tab("More"));
    expect(words(section("Access"))).toContain("Turn back on");
    await pressRow("Mike Tan");
    expect(shownTab()).toBe("Jobs");
    await pressRow("Dani Reyes");
    expect(shownTab()).toBe("Jobs");
  });
});

it("Given the new look is off, then nothing says Right now, the board is not asked and the panel has no tabs", async () => {
  look.setting = "off";
  busyDay();
  await openPage("/team");
  expect(words(host)).not.toContain("Right now");
  expect(words(pageRow("Dani Reyes"))).toContain("512-555-0142");
  expect(api.sent.some(({ id }) => id === "getBoard")).toBe(false);
  await pressRow("Dani Reyes");
  expect(tabNames()).toEqual([]);
});

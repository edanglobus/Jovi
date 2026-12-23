// Spec: agent-os/specs/2026-12-23-0040-web-customer-tech-panel (B469): Tech, Tech share and access,
// Permissions. The whole page in the shell; the API is a fake (test/people-api.fake.ts). Now is
// 2:10 PM, Tuesday Dec 22 2026, Chicago. Design: design/v4/side-panel/web-team-member.png.
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  B,
  badgeIn,
  DANI,
  dialog,
  footerButtons,
  host,
  inDialog,
  lastAsk,
  named,
  ok,
  STATUS_BADGES,
  STATUSES,
  section,
  sentTo,
  shown,
  words,
} from "../../../test/jobs-page.fake";
import {
  calm,
  confirm,
  DANI_PHONE,
  EVERY,
  follow,
  jobRows,
  link,
  member,
  numbered,
  omarJob,
  openPage,
  panels,
  panelText,
  press,
  pressEscape,
  pressRow,
  sarahJob,
  setBusinesses,
  setUp,
  share,
  tearDown,
  title,
  url,
  without,
  world,
} from "../../../test/people-panel.fake";
import { moneySettleHref } from "../money";

vi.mock("../../api", async () => (await import("../../../test/people-api.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/people-api.fake")).fakeAuth);

beforeEach(() => {
  setUp();
  world.jobs = [sarahJob(), omarJob()];
});
afterEach(tearDown);

/** The shared `Dialog` (440 px) is on the panel's layer: the later one in the page is on top. */
const isOverPanel = (check: Element | null) =>
  check?.classList.contains("max-w-[440px]") === true &&
  dialog()?.compareDocumentPosition(check) === Node.DOCUMENT_POSITION_FOLLOWING;

async function openDani() {
  await openPage("/team");
  await pressRow("Dani Reyes");
}
/** Dani as the team list answers her. */
const setDani = (parts: Parameters<typeof member>[0]) => {
  world.members[A] = [member(parts)];
};
const setBalance = (balanceCents: number) => {
  world.balances[A] = [
    { techId: DANI, techName: "Dani Reyes", balanceCents, jobs: 1, settledAt: null },
  ];
};
const balance = () => words(section("Balance"));
const settleUp = () => link("Settle up");
const percent = () => /(\d+)%/.exec(words(inDialog("Raise share")?.parentElement))?.[1];

describe("the tech panel", () => {
  it('Given a tech row, when it is pressed, then the panel shows "Technician · active", the name, the phone, Call and Text; no phone, then no links', async () => {
    await openDani();
    const head = panelText();
    const hrefs = ["Call", "Text", "Map"].map((name) => link(name)?.getAttribute("href"));
    setDani({ phone: null });

    await openDani();

    expect(head).toMatch(/^Technician · active ?Dani Reyes ?\(512\) 555-0142/);
    expect(hrefs).toEqual([`tel:${DANI_PHONE}`, `sms:${DANI_PHONE}`, undefined]);
    expect(panelText()).toMatch(/^Technician · active ?Dani Reyes/);
    expect(["Call", "Text", "Map"].filter((name) => link(name))).toEqual([]);
  });

  it('Given a balance of -41245, then it reads $412.45 and "Dani owes you"; given 5000, then $50.00 and "You owe Dani"', async () => {
    await openDani();
    const owes = balance();
    setBalance(5_000);

    await openDani();

    expect(owes).toContain("$412.45");
    expect(owes).toContain("Dani owes you");
    expect(owes).not.toMatch(/[-−]\$/);
    expect(balance()).toContain("$50.00");
    expect(balance()).toContain("You owe Dani");
  });

  it('Given a zero balance, or a tech `listBalances` leaves out, then it reads $0.00 and "Nothing to settle" with no Settle up', async () => {
    const seen = [];
    for (const balances of [
      [{ techId: DANI, techName: "Dani Reyes", balanceCents: 0, jobs: 0, settledAt: null }],
      [],
    ]) {
      world.balances[A] = balances;
      await openDani();
      seen.push({
        amount: balance().includes("$0.00"),
        words: balance().includes("Nothing to settle"),
        settleUp: settleUp() !== undefined,
      });
    }

    const nothing = { amount: true, words: true, settleUp: false };
    expect(seen).toEqual([nothing, nothing]);
  });

  it("Given a balance, when Settle up is pressed, then Money opens on Dani's confirm step and nothing was sent", async () => {
    await openDani();
    const href = settleUp()?.getAttribute("href");

    await follow(settleUp());

    expect(href).toBe(moneySettleHref(A, DANI));
    expect(url()).toMatch(/^\/money/);
    expect(words(dialog())).toContain("Dani Reyes");
    expect(inDialog("Mark as received")).toBeDefined();
    expect(sentTo("closeSettlement")).toEqual([]);
  });

  it("Given the balance fails to load, then it says so with Try again, shows no amount and no Settle up", async () => {
    world.fails.listBalances = "internal";
    await openDani();
    const broken = { text: balance(), settleUp: settleUp() };
    const tryAgain = named(section("Balance") ?? document.createElement("p"), "Try again");
    world.fails = {};

    await press(tryAgain);

    expect(broken.text).toMatch(/couldn't|didn't/i);
    expect(broken.text).not.toContain("$");
    expect(broken.settleUp).toBeUndefined();
    expect(balance()).toContain("$412.45");
  });

  it('Given Dani has two jobs today, then Today reads "2 jobs", with the done amount on the done one and the quote on the open one', async () => {
    await openDani();

    const rows = jobRows("Today");
    const done = rows.find((one) => one.includes("Sarah Miller")) ?? "";
    const open = rows.find((one) => one.includes("Omar Haddad")) ?? "";

    expect(words(section("Today"))).toContain("2 jobs");
    expect(rows).toHaveLength(2);
    expect(done).toContain(`${numbered(1042)} · Lockout · 10:30 AM`);
    expect(done).toContain("$185.00");
    expect(done).toContain("Done");
    expect(open).toContain(`${numbered(1041)} · Rekey · 5:15 PM`);
    expect(open).toContain("$130.00");
    expect(open).toContain("Accepted");
  });

  // Spec: agent-os/specs/2026-12-23-1331-one-status-word (B481).
  it("Given a job in each status, when a tech's drawer shows it, then it has its shared word and dot", async () => {
    const seen: Record<string, ReturnType<typeof badgeIn>> = {};
    for (const status of STATUSES) {
      world.jobs = [omarJob({ status })];
      await openDani();
      seen[status] = badgeIn(section("Today")?.querySelector("li"));
    }

    expect(seen).toEqual(STATUS_BADGES);
  });

  it('Given more jobs today than the 25 listed, then Today reads "25 of 30 jobs"', async () => {
    world.jobs = Array.from({ length: 30 }, (_, i) => sarahJob({ number: 1100 + i }));
    const { table } = api;
    api.table = async (body) => {
      const { value } = (await table(body)) as { value: { items: unknown[] } };
      return { ok: true, value: { ...value, items: value.items.slice(0, 25) } } as never;
    };
    await openDani();

    expect(jobRows("Today")).toHaveLength(25);
    expect(words(section("Today"))).toContain("25 of 30 jobs");
  });

  it("Given a business in Chicago and a browser in Tokyo, then Today asks from Chicago's midnight to the next", async () => {
    vi.stubEnv("TZ", "Asia/Tokyo");

    await openDani();

    expect(lastAsk()).toMatchObject({ businessId: A, techIds: [DANI], limit: 25 });
    expect(new Date(String(lastAsk().from)).toISOString()).toBe("2026-12-22T06:00:00.000Z");
    expect(new Date(String(lastAsk().to)).toISOString()).toBe("2026-12-23T06:00:00.000Z");
    expect(jobRows("Today")).toHaveLength(2);
  });

  it("Given no jobs today, then there is no Today", async () => {
    world.jobs = [sarahJob({ start: "2026-12-21T16:30:00.000Z" })];

    await openDani();

    expect(sentTo("searchJobsTable").length).toBeGreaterThan(0);
    expect(balance()).toContain("$412.45");
    expect(section("Today")).toBeUndefined();
  });

  it("Given today's jobs fail to load, then Today says so with Try again", async () => {
    world.fails.searchJobsTable = "internal";
    await openDani();
    const broken = words(section("Today"));
    const tryAgain = named(section("Today") ?? document.createElement("p"), "Try again");
    world.fails = {};

    await press(tryAgain);

    expect(broken).toMatch(/couldn't|didn't/i);
    expect(broken).not.toMatch(/\d jobs?/);
    expect(jobRows("Today")).toHaveLength(2);
  });
});

describe("tech share and access", () => {
  const raise = () => press(inDialog("Raise share"));

  it("Given no change to the share, then Save share and Cancel are not shown", async () => {
    await openDani();
    const untouched = footerButtons();
    await raise();
    const changed = footerButtons();

    await press(inDialog("Lower share"));

    expect(share("Only for Dani").picked).toBe(true);
    expect(untouched).toEqual([]);
    expect(changed).toEqual(["Cancel", "Save share"]);
    expect(footerButtons()).toEqual([]);
  });

  it('Given the share was changed, then "Share not saved yet", Cancel and Save share show; Cancel brings the saved share back and sends nothing', async () => {
    await openDani();
    await share("Business default").press();
    const changed = { text: panelText(), buttons: footerButtons() };

    await press(inDialog("Cancel"));

    expect(changed.text).toContain("Share not saved yet");
    expect(changed.buttons).toEqual(["Cancel", "Save share"]);
    expect(title()).toBe("Dani Reyes");
    expect(share("Only for Dani").picked).toBe(true);
    expect(percent()).toBe("40");
    expect(footerButtons()).toEqual([]);
    expect(sentTo("setMemberPercent")).toEqual([]);
  });

  it('Given Save share is pressed twice, then it is sent once, the panel stays open with the new share and "Share saved", and the footer goes', async () => {
    await openDani();
    await raise();
    const save = inDialog("Save share");

    act(() => {
      save?.click();
      save?.click();
    });
    await calm();

    expect(sentTo("setMemberPercent").map(({ input }) => input.body)).toEqual([
      { businessId: A, userId: DANI, techPercent: 41 },
    ]);
    expect(title()).toBe("Dani Reyes");
    expect(percent()).toBe("41");
    expect(panelText()).toContain("Share saved");
    expect(footerButtons()).toEqual([]);
  });

  it("Given a save fails, then the reason shows and the picked share stays", async () => {
    world.fails.setMemberPercent = "service_unavailable";
    await openDani();
    await raise();

    await press(inDialog("Save share"));

    expect(panelText()).toContain("Check your connection and try again.");
    expect(panelText()).not.toContain("Share saved");
    expect(percent()).toBe("41");
    expect(footerButtons()).toEqual(["Cancel", "Save share"]);
  });

  it("Given a turned off tech, then the share can't be changed and Turn back on shows", async () => {
    setDani({ active: false });

    await openDani();

    expect(panelText()).toMatch(/^Technician · turned off/);
    expect([share("Business default").off, share("Only for Dani").off]).toEqual([true, true]);
    for (const name of ["Raise share", "Lower share"]) {
      expect((inDialog(name) as HTMLButtonElement | undefined)?.disabled).toBe(true);
    }
    expect(inDialog("Turn back on")).toBeDefined();
    expect(inDialog("Turn off")).toBeUndefined();
    expect(footerButtons()).toEqual([]);
  });

  it("Given Turn off, when it is pressed, then the confirm opens over the panel, and Escape closes only the confirm", async () => {
    await openDani();

    await press(inDialog("Turn off"));
    const asked = words(confirm());
    const isOver = isOverPanel(confirm());
    await pressEscape(confirm());

    expect(asked).toContain("Turn off Dani?");
    expect(isOver).toBe(true);
    expect(confirm()).toBeNull();
    expect(title()).toBe("Dani Reyes");
    expect(sentTo("disableMember")).toEqual([]);
  });

  it("Given a turned off tech and `team.erase`, then Erase personal data and its confirm work as before", async () => {
    await setBusinesses({ [A]: [...EVERY, "team.erase"] });
    setDani({ active: false });
    await openDani();
    const role = dialog()?.getAttribute("role");
    const part = section("Erase personal data");

    await press(inDialog("Erase Dani's data"));
    const asked = words(confirm());
    await pressEscape(confirm());
    const kept = { title: title(), confirm: confirm(), sent: sentTo("eraseMember").length };
    await press(inDialog("Erase Dani's data"));
    await press(named(confirm() ?? document.createElement("p"), "Erase for good"));

    expect(role).toBe("region");
    expect(part).toBeDefined();
    expect(asked).toContain("Erase Dani's data?");
    expect(kept).toEqual({ title: "Dani Reyes", confirm: null, sent: 0 });
    expect(sentTo("eraseMember").map(({ input }) => input.body)).toEqual([
      { businessId: A, userId: DANI },
    ]);
    expect(panels()).toEqual([]);
    expect(shown()).not.toContain("Dani Reyes");
  });
});

const jordan = {
  userId: "0193b6a0-7c00-7000-8000-0000000000d0",
  name: "Jordan Hayes",
  phone: "+13475550188",
  leftAt: "2026-12-03T18:00:00.000Z",
  jobs: 38,
  erasedAt: null,
  balanceCents: null,
};

describe("dialogs of the page with a tech open", () => {
  it("Given a tech is open, when Invite a tech is pressed, then the form opens over the panel, and Escape closes only the form", async () => {
    await openDani();
    const invite = () =>
      [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].find((one) =>
        words(one).includes("Mobile phone"),
      ) ?? null;
    await press(named(host, "Invite a tech"));
    const isModal = invite()?.getAttribute("aria-modal");
    const tech = panels().find((one) => words(one).includes("Dani Reyes"));
    // Both are on the same layer: the later one in the page is on top.
    const order = invite() && tech?.compareDocumentPosition(invite() as HTMLElement);
    await pressEscape(invite());

    expect(isModal).toBe("true");
    expect(order).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(invite()).toBeNull();
    expect(title()).toBe("Dani Reyes");
  });

  it("Given a tech is open, when a past member's Erase data is pressed, then the confirm opens over the panel, and Escape closes only the confirm", async () => {
    await setBusinesses({ [A]: [...EVERY, "team.erase"] });
    api.answers.listPastMembers = () => ok({ pastMembers: [jordan] });
    await openDani();
    await press(named(host, "Erase data"));
    const isOver = isOverPanel(confirm());
    await pressEscape(confirm());

    expect(isOver).toBe(true);
    expect(confirm()).toBeNull();
    expect(title()).toBe("Dani Reyes");
  });
});

describe("the tech panel: permissions", () => {
  it("Given no `balance.view_all` in this business, then the balance is not shown and `listBalances` is not asked", async () => {
    // Held in another business only.
    await setBusinesses({ [A]: without("balance.view_all"), [B]: ["balance.view_all"] });

    await openDani();

    expect(jobRows("Today")).toHaveLength(2);
    expect(section("Balance")).toBeUndefined();
    expect(sentTo("listBalances")).toEqual([]);
  });

  it("Given `balance.view_all` but no `settlement.manage`, or Money showing another business, then the balance shows with no Settle up", async () => {
    const earlier = "0193b6a0-7c00-7000-8000-000000000001";
    const seen = [];
    const both: Record<string, string[]>[] = [
      { [A]: without("settlement.manage"), [B]: ["settlement.manage"] },
      // Money shows the first business by id that has the action.
      { [earlier]: ["balance.view_all", "settlement.manage"], [A]: EVERY },
    ];
    for (const businesses of both) {
      await setBusinesses(businesses);
      await openDani();
      seen.push({ amount: balance().includes("$412.45"), settleUp: settleUp() !== undefined });
    }

    const shownOnly = { amount: true, settleUp: false };
    expect(seen).toEqual([shownOnly, shownOnly]);
  });

  it("Given no `job.view_all` in this business, then Today is not shown and not asked", async () => {
    await setBusinesses({ [A]: without("job.view_all"), [B]: ["job.view_all"] });

    await openDani();

    expect(balance()).toContain("$412.45");
    expect(section("Today")).toBeUndefined();
    expect(sentTo("searchJobsTable")).toEqual([]);
  });

  it("Given a member action answers 403 or 404, then the panel closes and no names or phones stay on screen", async () => {
    const seen = [];
    for (const code of ["permission_denied", "not_found"]) {
      world.fails = {};
      await openDani();
      await press(inDialog("Raise share"));
      world.fails.setMemberPercent = code;

      await press(inDialog("Save share"));

      seen.push({
        sent: sentTo("setMemberPercent").length,
        panels: panels().length,
        stillShown: ["Dani", "555-0142", "Mike Tan", "Sarah Miller"].filter((one) =>
          shown().includes(one),
        ),
      });
    }

    expect(seen).toEqual([
      { sent: 1, panels: 0, stillShown: [] },
      { sent: 2, panels: 0, stillShown: [] },
    ]);
  });
});

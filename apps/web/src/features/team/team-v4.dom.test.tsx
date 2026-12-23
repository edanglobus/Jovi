// Spec: agent-os/specs/2026-12-23-1931-web-customers-team-v4 (B348): Team, Owes you, Permissions.
// The whole page in the shell; the API is a fake (test/people-api.fake.ts): Avi the owner, Dani at
// 40% who owes $412.45, Mike at the 35% default with no entries. Now is 2:10 PM, Tuesday Dec 22
// 2026, Chicago. Design: design/v4/side-panel/web-team-member.png.
// Assumed markup: `DataTable` of @jovi/ui/web, a row's open button has `data-row-open`.
import type { ListedBalance, TeamMember } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { waitingInvite } from "../../../test/invites.fake";
import {
  A,
  api,
  B,
  button,
  DANI,
  dialog,
  host,
  inDialog,
  lines,
  MIKE,
  section,
  sentTo,
  setWindowWidth,
  shown,
  words,
} from "../../../test/jobs-page.fake";
import {
  back,
  calm,
  cardOf,
  cellsOf,
  correctIt,
  EVERY,
  fillWorld,
  follow,
  headersOf,
  hold,
  isMarked,
  link,
  member,
  mike,
  numbered,
  openerOf,
  openPage,
  pageRow,
  panels,
  press,
  pressFocused,
  pressJob,
  pressRow,
  sarahJob,
  setBusinesses,
  setUp,
  share,
  tableOf,
  tearDown,
  title,
  without,
  world,
} from "../../../test/people-panel.fake";

vi.mock("../../api", async () => (await import("../../../test/people-api.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/people-api.fake")).fakeAuth);

beforeEach(() => {
  setUp();
  world.jobs = [sarahJob()];
});
afterEach(tearDown);

const SAM = "0193b6a0-7c00-7000-8000-0000000000a7";
const OWES = 3;
const sam = (parts: Partial<TeamMember> = {}) =>
  member({ userId: SAM, name: "Sam Hill", phone: "+13475550101", ...parts });
const setTeam = (...members: TeamMember[]) => {
  world.members[A] = members;
};
const dani = () => member();
function owner(parts: Partial<TeamMember> = {}) {
  return member({
    userId: "0193b6a0-7c00-7000-8000-0000000000af",
    name: "Olga Owner",
    phone: "+13475550199",
    roleKey: "owner",
    roleName: "Owner",
    manages: true,
    takesJobs: false,
    techPercent: null,
    percentInUse: 35,
    ...parts,
  });
}
const balance = (techId: string, balanceCents: number): ListedBalance => ({
  techId,
  techName: "Someone",
  balanceCents,
  jobs: 1,
  settledAt: null,
});
/** The members' table, by the name of its first column. */
const members = () => tableOf("Name");
const memberNames = () =>
  [...(members()?.querySelectorAll("tbody tr") ?? [])].map((row) => cellsOf(row)[0]?.[0]);
/** The Owes you cell of a person, as lines. */
const owes = (name: string) => cellsOf(pageRow(name))[OWES];
const panelBalance = () => words(section("Balance"));

describe("web Team v4 rows", () => {
  it('Given the page, then the title is "Team", the line under it "Who works with you and what they earn.", and Invite a tech opens the form', async () => {
    await openPage("/team");
    const [heading, text] = [words(host.querySelector("h1")), lines(host)];

    await press(button("Invite a tech"));

    expect(heading).toBe("Team");
    expect(text).toContain("Who works with you and what they earn.");
    expect(words(dialog())).toContain("Mobile phone");
  });

  it("Given the members, then the columns are Name, Share, Status and Owes you, in the API's order, and invites stay in their own table above", async () => {
    waitingInvite();
    setTeam(mike(), owner(), dani());

    await openPage("/team");

    const invites = tableOf("Waiting to join");
    expect(headersOf(members())).toEqual(["Name", "Share", "Status", "Owes you"]);
    expect(memberNames()).toEqual(["Mike Tan", "Olga Owner", "Dani Reyes"]);
    expect(words(invites)).toContain("Luis Perez");
    expect(invites?.compareDocumentPosition(members() as Element)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it('Given a tech, then the row reads the name over "(347) 555-0101"; with no name the phone once; given someone who manages, then "Owner · (347) 555-0101" is under the name, or "Owner" with no phone', async () => {
    setTeam(
      sam(),
      sam({ userId: DANI, name: null, phone: "+13475550102" }),
      owner(),
      owner({ userId: MIKE, name: "Pat Partner", phone: null }),
    );

    await openPage("/team");

    const first = ["Sam Hill", "(347) 555-0102", "Olga Owner", "Pat Partner"].map(
      (name) => cellsOf(pageRow(name))[0],
    );
    expect(first).toEqual([
      ["Sam Hill", "(347) 555-0101"],
      ["(347) 555-0102"],
      ["Olga Owner", "Owner · (347) 555-0199"],
      ["Pat Partner", "Owner"],
    ]);
  });

  it('Given a tech at 40%, then Share reads "40%"; a 35% default "35% · default"; someone who manages "—"; given a turned off tech, then Status reads "Disabled"; else "Active"', async () => {
    setTeam(owner(), dani(), mike(), sam({ active: false }));

    await openPage("/team");

    const seen = ["Olga Owner", "Dani Reyes", "Mike Tan", "Sam Hill"].map((name) =>
      cellsOf(pageRow(name)).slice(1, 3).flat(),
    );
    expect(seen).toEqual([
      ["—", "Active"],
      ["40%", "Active"],
      ["35% · default", "Active"],
      ["40%", "Disabled"],
    ]);
  });

  it('Given 3 techs and an owner, then the footer reads "3 techs"; given no tech and no invite, then the row after the owner\'s invites the first tech (B560)', async () => {
    setTeam(owner(), dani(), mike(), sam());
    await openPage("/team");
    const footer = lines(host).includes("3 techs");
    setTeam(owner());

    await openPage("/team");

    expect(footer).toBe(true);
    expect(shown()).toContain("Olga Owner");
    expect(shown()).toContain("Your first tech goes here");
    const next = [...host.querySelectorAll("tbody tr")].find((row) =>
      row.textContent?.includes("Your first tech goes here"),
    );
    expect(next?.querySelector("button")?.textContent).toBe("Invite a tech");
  });

  it("Given a tech's row, when it is clicked or Enter is pressed on its open button, then the panel opens and the row is marked; when it closes, then the focus is back there", async () => {
    const seen = [];
    for (const openIt of [
      () => pressRow("Mike Tan"),
      () => pressFocused(openerOf(pageRow("Mike Tan"))),
    ]) {
      await openPage("/team");
      await openIt();
      const opened = {
        title: title(),
        marked: isMarked(pageRow("Mike Tan")),
        other: isMarked(pageRow("Dani Reyes")),
      };
      await press(inDialog("Close"));
      const opener = openerOf(pageRow("Mike Tan"));
      seen.push({
        ...opened,
        closed: panels().length === 0,
        focused: opener !== null && document.activeElement === opener,
      });
    }

    const right = { title: "Mike Tan", marked: true, other: false, closed: true, focused: true };
    expect(seen).toEqual([right, right]);
  });

  it("Given a row of someone who manages, then it has no open button and a click opens nothing", async () => {
    setTeam(owner(), dani());
    await openPage("/team");

    await pressRow("Olga Owner");

    expect(openerOf(pageRow("Dani Reyes"))).not.toBeNull();
    expect(openerOf(pageRow("Olga Owner"))).toBeNull();
    expect(panels()).toEqual([]);
  });

  it("Given 899 px, then each member is a card with name, phone, share, status and balance, and only a tech's opens", async () => {
    setWindowWidth(899);
    setTeam(owner(), dani());
    await openPage("/team");
    const [boss, tech] = [cardOf("Olga Owner"), cardOf("Dani Reyes")];
    const said = [lines(boss), lines(tech)];
    const table = host.querySelector("table");
    await press(boss);
    const afterBoss = panels().length;

    await press(openerOf(tech));

    expect(table).toBeNull();
    expect(said).toEqual([
      ["Olga Owner", "Owner · (347) 555-0199", "—", "—", "Active"],
      ["Dani Reyes", "(512) 555-0142", "$412.45", "40%", "Active"],
    ]);
    expect(openerOf(cardOf("Olga Owner"))).toBeNull();
    expect(afterBoss).toBe(0);
    expect(title()).toBe("Dani Reyes");
  });
});

describe("web Team v4 Owes you", () => {
  it('Given balances of -41245, 5000 and 0, then the cells read "$412.45", "$50.00" over "You owe", and "$0.00"', async () => {
    setTeam(dani(), mike(), sam());
    world.balances[A] = [balance(DANI, -41_245), balance(MIKE, 5_000), balance(SAM, 0)];

    await openPage("/team");

    expect(["Dani Reyes", "Mike Tan", "Sam Hill"].map(owes)).toEqual([
      ["$412.45"],
      ["$50.00", "You owe"],
      ["$0.00"],
    ]);
  });

  it('Given a tech `listBalances` leaves out, then the cell reads "$0.00"; someone who manages and is left out "—"', async () => {
    const boss = owner();
    setTeam(boss, mike());
    world.balances[A] = [];
    await openPage("/team");
    const leftOut = [owes("Mike Tan"), owes("Olga Owner")];
    world.balances[A] = [balance(boss.userId, -7_500)];

    await openPage("/team");

    expect(leftOut).toEqual([["$0.00"], ["—"]]);
    expect(owes("Olga Owner")).toEqual(["$75.00"]);
  });

  it("Given balances are loading, then the team shows and no cell has an amount", async () => {
    const answer = hold("listBalances");
    await openPage("/team");
    const text = words(members());

    answer();
    await calm();

    expect(text).toContain("Dani Reyes");
    expect(text).toContain("Owes you");
    expect(text).not.toContain("$");
    expect(owes("Dani Reyes")).toEqual(["$412.45"]);
  });

  it('Given balances fail to load, then the team still shows, the cells read "—", the footer says "Balances couldn\'t load", and Try again asks only for them', async () => {
    world.fails.listBalances = "internal";
    await openPage("/team");
    const cells = [owes("Dani Reyes"), owes("Mike Tan")];
    const said = shown().includes("Balances couldn't load");
    world.fails = {};
    const before = api.sent.length;

    await press(button("Try again"));

    expect(cells).toEqual([["—"], ["—"]]);
    expect(said).toBe(true);
    expect(api.sent.slice(before).map(({ id }) => id)).toEqual(["listBalances"]);
    expect(owes("Dani Reyes")).toEqual(["$412.45"]);
    expect(shown()).not.toContain("Balances couldn't load");
  });

  it("Given balances were read and a new read fails, then no old amount stays", async () => {
    await openPage("/team");
    const before = owes("Dani Reyes");
    await pressRow("Dani Reyes");
    world.fails.listBalances = "internal";

    // A saved share reads the whole team again.
    await share("Business default").press();
    await press(inDialog("Save share"));

    expect(before).toEqual(["$412.45"]);
    expect(owes("Dani Reyes")).toEqual(["—"]);
    expect(shown()).not.toContain("$412.45");
  });

  it("Given a tech was settled or a job corrected from the panel, when the balance is read again, then the row and the panel show the same amount", async () => {
    await openPage("/team");
    await pressRow("Dani Reyes");
    const first = [owes("Dani Reyes"), panelBalance().includes("$412.45")];
    world.balances[A] = [balance(DANI, -50_000)];
    await pressJob("Today", numbered(1042));
    await correctIt();
    await press(back("Dani Reyes"));
    const corrected = [owes("Dani Reyes"), panelBalance().includes("$500.00")];

    await follow(link("Settle up"));
    world.balances[A] = [balance(DANI, 0)];
    await follow(host.querySelector('a[href="/team"]'));
    await pressRow("Dani Reyes");

    expect(first).toEqual([["$412.45"], true]);
    expect(corrected).toEqual([["$500.00"], true]);
    expect([owes("Dani Reyes"), panelBalance().includes("$0.00")]).toEqual([["$0.00"], true]);
  });
});

describe("web Team v4 permissions", () => {
  it("Given no `balance.view_all` in this business, or only in business B when Team shows A, then there is no Owes you column and nothing is asked for A's balances", async () => {
    const seen = [];
    const both: Record<string, string[]>[] = [
      { [A]: without("balance.view_all") },
      { [A]: without("balance.view_all"), [B]: ["balance.view_all"] },
    ];
    for (const businesses of both) {
      await setBusinesses(businesses);
      await openPage("/team");
      seen.push({ headers: headersOf(members()), asked: sentTo("listBalances").length });
    }

    const none = { headers: ["Name", "Share", "Status"], asked: 0 };
    expect(seen).toEqual([none, none]);
  });

  it("Given 899 px and no `balance.view_all` in this business, then no card has a balance and nothing is asked", async () => {
    setWindowWidth(899);
    await setBusinesses({ [A]: without("balance.view_all") });
    setTeam(owner(), dani());

    await openPage("/team");

    expect([lines(cardOf("Olga Owner")), lines(cardOf("Dani Reyes"))]).toEqual([
      ["Olga Owner", "Owner · (347) 555-0199", "—", "Active"],
      ["Dani Reyes", "(512) 555-0142", "40%", "Active"],
    ]);
    expect(sentTo("listBalances")).toEqual([]);
  });

  it("Given the page changes from business A to B, then no tech or amount of A shows or is asked for B", async () => {
    world.members[B] = [sam()];
    world.balances[B] = [balance(SAM, 5_000)];
    await openPage("/team");
    await pressRow("Dani Reyes");
    const before = owes("Dani Reyes");
    const asked = api.sent.length;

    await setBusinesses({ [B]: EVERY });

    const ofB = JSON.stringify(api.sent.slice(asked));
    expect(before).toEqual(["$412.45"]);
    expect(memberNames()).toEqual(["Sam Hill"]);
    expect(owes("Sam Hill")).toEqual(["$50.00", "You owe"]);
    expect(panels()).toEqual([]);
    for (const old of ["Dani", "Mike", "$412.45"]) expect(shown()).not.toContain(old);
    for (const old of [A, DANI, MIKE]) expect(ofB).not.toContain(old);
  });

  it("Given any team read or action answers 403 or 404, then no name, phone or amount stays on screen", async () => {
    const seen = [];
    for (const code of ["permission_denied", "not_found"]) {
      for (const route of ["listMembers", "listInvites", "setMemberPercent", "disableMember"]) {
        fillWorld();
        world.jobs = [];
        await openPage("/team");
        await pressRow("Dani Reyes");
        const before = owes("Dani Reyes")?.[0];
        world.fails[route] = code;
        if (route === "disableMember") {
          await press(inDialog("Turn off"));
          await press(
            [...document.querySelectorAll<HTMLElement>('[role="alertdialog"] button')].at(-1),
          );
        } else {
          await share("Business default").press();
          await press(inDialog("Save share"));
        }
        const left = ["Avi Cohen", "Dani", "(512) 555-0142", "$412.45"].filter((one) =>
          shown().includes(one),
        );
        seen.push({ route, code, before, left });
      }
    }

    expect(seen.map(({ before }) => before)).toEqual(seen.map(() => "$412.45"));
    expect(seen.filter(({ left }) => left.length > 0)).toEqual([]);
  });

  it.each(["permission_denied", "not_found"])(
    "Given a 403 or 404 of `listBalances` alone, then it only hides the amounts: %s",
    async (code) => {
      await openPage("/team");
      const before = owes("Dani Reyes");
      world.fails.listBalances = code;

      await openPage("/team");

      expect(before).toEqual(["$412.45"]);
      expect(memberNames()).toEqual(["Avi Cohen", "Dani Reyes", "Mike Tan"]);
      expect(words(members())).toContain("(512) 555-0142");
      expect(shown()).not.toContain("$");
    },
  );
});

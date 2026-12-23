// Spec: agent-os/specs/2026-12-23-1931-web-customers-team-v4 (B348): Team search, Past members and
// the confirms. The whole page in the shell; the API is a fake (test/people-api.fake.ts): Avi the
// owner, Dani and Mike, plus Sam, two waiting invites and Jordan who left.
// The confirms' own lines (open jobs, errors, sent once, 403 and 404): components/*.dom.test.tsx.
// Assumed markup: the confirm is `Dialog` of @jovi/ui/web (440 px wide).
import type { PastMember } from "@jovi/shared";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tomsInvite, waitingInvite } from "../../../test/invites.fake";
import {
  A,
  api,
  B,
  DANI,
  dialog,
  failed,
  host,
  inDialog,
  lines,
  named,
  ok,
  sentTo,
  setWindowWidth,
  shown,
  words,
} from "../../../test/jobs-page.fake";
import {
  calm,
  cardOf,
  cellsOf,
  confirm,
  EVERY,
  headersOf,
  hold,
  member,
  openPage,
  pageRow,
  panels,
  press,
  pressEscape,
  pressFocused,
  pressRow,
  searchFor,
  setBusinesses,
  setUp,
  tableOf,
  tearDown,
  title,
  url,
  world,
} from "../../../test/people-panel.fake";

vi.mock("../../api", async () => (await import("../../../test/people-api.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/people-api.fake")).fakeAuth);

const JORDAN = "0193b6a0-7c00-7000-8000-0000000000d0";
const jordan = (parts: Partial<PastMember> = {}): PastMember => ({
  userId: JORDAN,
  name: "Jordan Hayes",
  phone: "+13475550188",
  leftAt: "2026-12-03T18:00:00.000Z",
  jobs: 38,
  erasedAt: null,
  balanceCents: null,
  ...parts,
});
const removed = () =>
  jordan({
    userId: "0193b6a0-7c00-7000-8000-0000000000d2",
    name: null,
    phone: null,
    jobs: 9,
    erasedAt: "2026-11-01T18:00:00.000Z",
  });
const ERASER = [...EVERY, "team.erase"];

beforeEach(() => {
  setUp();
  world.jobs = [];
  world.members[A]?.push(
    member({
      userId: "0193b6a0-7c00-7000-8000-0000000000a7",
      name: "Sam Hill",
      phone: "+13475550101",
    }),
  );
  waitingInvite();
  tomsInvite();
  api.answers.listPastMembers = () => ok({ pastMembers: [jordan(), removed()] });
});
afterEach(tearDown);

const find = (text: string) => searchFor("Search name or phone", text);
/** The first line of each row on the page, by table. */
const people = () =>
  [...host.querySelectorAll("table")].map((table) =>
    // Outline rows show no one (B560).
    [...table.querySelectorAll("tbody tr:not([aria-hidden])")].map((row) => cellsOf(row)[0]?.[0]),
  );

describe("web Team v4 search", () => {
  it('Given "dan" is typed, then only people whose name has it show, any case, a list with no match is not drawn, and nothing new is asked', async () => {
    await setBusinesses({ [A]: ERASER });
    await openPage("/team");
    const before = { lists: people().length, asked: api.sent.length };

    await find("dan");
    const small = people();
    await find("DAN");

    // Jordan has it too: "jorDAN".
    const found = [["Dani Reyes"], ["Jordan Hayes"]];
    expect(before.lists).toBe(3);
    expect(small).toEqual(found);
    expect(people()).toEqual(found);
    expect(api.sent).toHaveLength(before.asked);
  });

  it('Given "555-0142" or "5550142", then the person with that phone shows; given part of an email, then the waiting invite with it shows', async () => {
    await openPage("/team");
    const seen = [];

    for (const text of ["555-0142", "5550142", "tom@ex"]) {
      await find(text);
      seen.push(people());
    }

    expect(seen).toEqual([[["Dani Reyes"]], [["Dani Reyes"]], [["Tom Nguyen"]]]);
  });

  it('Given a search that matches one of 3 techs, then the footer reads "1 of 3 techs"', async () => {
    await openPage("/team");
    const all = lines(host).includes("3 techs");

    await find("mike");

    expect(all).toBe(true);
    expect(lines(host)).toContain("1 of 3 techs");
  });

  it('Given no match in any list, then "No one matches “xyz”" shows', async () => {
    await setBusinesses({ [A]: ERASER });
    await openPage("/team");

    await find("xyz");

    expect(people()).toEqual([]);
    expect(shown()).toContain("No one matches “xyz”");
    expect(shown()).not.toContain("Past members");
    expect(shown()).not.toContain("Your first tech goes here");
    await press(
      [...host.querySelectorAll("button")].find((one) => one.textContent === "Clear search"),
    );
    expect(people()).not.toEqual([]);
  });

  it("Given a tech is open, when the search drops their row, then the panel stays open", async () => {
    await openPage("/team");
    await pressRow("Dani Reyes");

    await find("mike");

    expect(people()).toEqual([["Mike Tan"]]);
    expect(title()).toBe("Dani Reyes");
  });

  it("Given a search text, then it is not in the URL, and it is empty after the business changes", async () => {
    await openPage("/team");
    await find("dan");
    const href = url();

    await setBusinesses({ [B]: EVERY });

    expect(href).toBe("/team");
    expect(url()).toBe("/team");
    expect(
      host.querySelector<HTMLInputElement>('input[placeholder="Search name or phone"]')?.value,
    ).toBe("");
    expect(people()).toEqual([["Avi Cohen", "Your first tech goes here"]]);
  });
});

describe("web Team v4 past members", () => {
  beforeEach(() => setBusinesses({ [A]: ERASER }));

  it('Given past members, then their table has the title and line of today, Person, Left, What stays, and Erase data named "Erase Jordan\'s data"; an erased one has no button', async () => {
    await openPage("/team");

    const table = tableOf("Person");
    const erase = named(pageRow("Jordan Hayes"), "Erase Jordan's data");
    expect(lines(host)).toContain("Past members");
    expect(shown()).toContain(
      "People who left the business on their own. Their past jobs and money stay.",
    );
    expect(headersOf(table).slice(0, 3)).toEqual(["Person", "Left", "What stays"]);
    expect(cellsOf(pageRow("Jordan Hayes")).slice(0, 3)).toEqual([
      ["Jordan Hayes", "(347) 555-0188"],
      ["Left on their own, Dec 3"],
      ["38 jobs"],
    ]);
    expect(words(erase)).toBe("Erase data");
    expect(cellsOf(pageRow("Removed person")).flat()).toEqual([
      "Removed person",
      "Left on their own, Dec 3",
      "9 jobs · erased Nov 1",
    ]);
    expect(pageRow("Removed person").querySelector("button")).toBeNull();
  });

  it("Given 899 px, then each past member is a card with the same facts and button", async () => {
    setWindowWidth(899);
    await openPage("/team");
    const card = cardOf("Jordan Hayes");
    const gone = cardOf("Removed person");

    await press(named(card, "Erase Jordan's data"));

    expect(host.querySelector("table")).toBeNull();
    for (const fact of ["(347) 555-0188", "Left on their own, Dec 3", "38 jobs", "Erase data"]) {
      expect(words(card)).toContain(fact);
    }
    expect(words(gone)).toContain("9 jobs · erased Nov 1");
    expect(gone.querySelector("button")).toBeNull();
    expect(words(confirm())).toContain("Erase Jordan's data?");
  });
});

/** The three ways to a confirm, each with Dani's panel open. */
const CONFIRMS = [
  {
    name: "Turn off",
    active: true,
    opener: () => inDialog("Turn off"),
    safe: "Keep Dani on",
    act: "Turn off",
    route: "disableMember",
  },
  {
    name: "Erase from the panel",
    active: false,
    opener: () => inDialog("Erase Dani's data"),
    safe: "Keep data",
    act: "Erase for good",
    route: "eraseMember",
  },
  {
    name: "Erase from Past members",
    active: true,
    opener: () => named(host, "Erase Jordan's data"),
    safe: "Keep data",
    act: "Erase for good",
    route: "eraseMember",
  },
];
const inConfirm = (name: string) => named(confirm() ?? document.createElement("p"), name);

describe("web Team v4 confirms", () => {
  beforeEach(() => setBusinesses({ [A]: ERASER }));

  async function openDani(active: boolean) {
    world.members[A] = (world.members[A] ?? []).map((one) =>
      one.userId === DANI ? { ...one, active } : one,
    );
    await openPage("/team");
    await pressRow("Dani Reyes");
  }

  it.each(CONFIRMS)(
    "Given $name, then the confirm is an `alertdialog` over the page and any open panel, with the safe button first, and Escape closes only the confirm; closed with the safe button or Escape, then the focus goes back to the button that opened it",
    async ({ active, opener, safe, act, route }) => {
      await openDani(active);
      await pressFocused(opener());
      const isShared = confirm()?.classList.contains("max-w-[440px]");
      const isOver =
        dialog()?.compareDocumentPosition(confirm() as Element) ===
        Node.DOCUMENT_POSITION_FOLLOWING;
      const buttons = [...(confirm()?.querySelectorAll("button") ?? [])].map(words);

      await pressEscape(confirm());
      const afterEscape = { confirm: confirm(), title: title(), focus: document.activeElement };
      const escapedTo = opener();
      await pressFocused(opener());
      await press(inConfirm(safe));

      expect(isShared).toBe(true);
      expect(isOver).toBe(true);
      expect(buttons).toEqual([safe, act]);
      expect(afterEscape.confirm).toBeNull();
      expect(afterEscape.title).toBe("Dani Reyes");
      expect(afterEscape.focus).toBe(escapedTo);
      expect(confirm()).toBeNull();
      expect(title()).toBe("Dani Reyes");
      expect(document.activeElement).toBe(opener());
      expect(sentTo(route)).toEqual([]);
    },
  );

  it("Given a confirm closes after it worked and the button that opened it is gone, then the focus goes to the panel", async () => {
    await openDani(true);
    await pressFocused(inDialog("Turn off"));
    const isShared = confirm()?.classList.contains("max-w-[440px]");
    await press(inConfirm("Turn off"));
    const off = {
      confirm: confirm(),
      button: inDialog("Turn off"),
      inPanel: dialog()?.contains(document.activeElement),
    };

    api.answers.eraseMember = () => {
      api.answers.listPastMembers = () => ok({ pastMembers: [removed()] });
      return ok({
        member: { businessId: A, userId: JORDAN, erasedAt: "2026-12-22T20:10:00.000Z" },
      });
    };
    await pressFocused(named(host, "Erase Jordan's data"));
    await press(inConfirm("Erase for good"));
    await calm();

    const gone = { confirm: null, button: undefined, inPanel: true };
    expect(isShared).toBe(true);
    expect(off).toEqual(gone);
    expect({
      confirm: confirm(),
      button: named(host, "Erase Jordan's data"),
      inPanel: dialog()?.contains(document.activeElement),
    }).toEqual(gone);
    expect(panels()).toHaveLength(1);
  });

  it("Given an erase from Past members worked with no panel open, then the focus goes to the page's heading, also when the search drops the row", async () => {
    const seen = [];
    for (const search of ["", "jordan"]) {
      api.answers.listPastMembers = () => ok({ pastMembers: [jordan(), removed()] });
      api.answers.eraseMember = () => {
        api.answers.listPastMembers = () => ok({ pastMembers: [removed()] });
        return ok({
          member: { businessId: A, userId: JORDAN, erasedAt: "2026-12-22T20:10:00.000Z" },
        });
      };
      await openPage("/team");
      if (search) await find(search);
      await pressFocused(named(host, "Erase Jordan's data"));
      await press(inConfirm("Erase for good"));
      await calm();
      seen.push([confirm(), document.activeElement === host.querySelector("h1")]);
    }

    expect(seen).toEqual([
      [null, true],
      [null, true],
    ]);
  });

  it("Given the page changes from business A to B with an erase confirm open, then it is closed in B, stays closed back in A, and nothing is sent", async () => {
    world.members[B] = [member()];
    const both = { [A]: ERASER, [B]: ERASER };
    await openPage("/team");
    await pressFocused(named(host, "Erase Jordan's data"));
    const inA = words(confirm()).includes("Erase Jordan's data?");

    await setBusinesses({ [B]: ERASER });
    const inB = { confirm: confirm(), rows: people().flat().includes("Jordan Hayes") };
    await setBusinesses(both);
    await setBusinesses({ [A]: ERASER });

    expect(inA).toBe(true);
    expect(inB).toEqual({ confirm: null, rows: true });
    expect(confirm()).toBeNull();
    expect(sentTo("eraseMember")).toEqual([]);
  });

  it.each(["member_has_started_job", "permission_denied", "ok"])(
    "Given an erase in A answers %s after the page changed to B, then B's own confirm for the same person and B's team stay as they are",
    async (answer) => {
      world.members[B] = [member()];
      await openPage("/team");
      await pressFocused(named(host, "Erase Jordan's data"));
      const release = hold("eraseMember");
      await press(inConfirm("Erase for good"));
      await setBusinesses({ [B]: ERASER });
      await pressFocused(named(host, "Erase Jordan's data"));
      const before = words(confirm());

      await act(async () =>
        release(
          (answer === "ok"
            ? ok({
                member: { businessId: A, userId: JORDAN, erasedAt: "2026-12-22T20:10:00.000Z" },
              })
            : failed(answer)) as never,
        ),
      );
      await calm();

      expect(before).toContain("Erase Jordan's data?");
      expect(words(confirm())).toBe(before);
      expect(people().flat()).toContain("Dani Reyes");
      expect(sentTo("eraseMember").map(({ input }) => input.body?.businessId)).toEqual([A]);
    },
  );
});

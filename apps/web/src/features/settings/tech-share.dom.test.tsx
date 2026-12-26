// The Tech share row of Settings, Business (B474): money, so who keeps their own share is always
// said. Spec: agent-os/specs/2026-12-23-0013-web-settings-business (Tech share).
// Assumed markup: test/settings-page.fake.tsx; the row's one text field holds the percent (with or
// without "%"), by it the buttons "Lower share" and "Raise share".
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  callsOf,
  edit,
  failed,
  field,
  hold,
  inRow,
  isOpen,
  lineUnder,
  open,
  owner,
  press,
  save,
  says,
  setUp,
  tearDown,
  tech,
  type,
  world,
  writes,
} from "../../../test/settings-page.fake";
import * as pages from ".";

vi.mock("../../api", async () => (await import("../../../test/settings-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/settings-page.fake")).fakeAuth);
vi.mock("../../config", async () => (await import("../../../test/settings-page.fake")).fakeConfig);

const ROW = "Tech share";
const FROM_NOW_ON = "Counts for jobs closed from now on";
const share = () => field(ROW).value.replace("%", "").trim();
const typeShare = (text: string) => type(field(ROW), text);
const show = () => open(pages);
async function openRow() {
  await show();
  await edit(ROW);
}

beforeEach(setUp);
afterEach(tearDown);

describe("Tech share, closed", () => {
  it('Given a default of 35% and Carlos with his own 40%, then the row says "35% of each job, after parts" and "Carlos has a set share, 40%"', async () => {
    await show();

    expect(says(ROW)).toContain("35% of each job, after parts");
    expect(says(ROW)).toContain("Carlos has a set share, 40%");
    expect(callsOf("getBusinessSplit")).toEqual([{ params: { businessId: A } }]);
  });

  it("Given two or more techs with their own share, then the row says how many", async () => {
    world.members = [
      owner(),
      tech("Carlos", { techPercent: 40 }),
      tech("Dani", { techPercent: 30 }),
      tech("Mike"),
    ];

    await show();

    expect(says(ROW)).toMatch(/\b2 techs\b.*\bset share/i);
    expect(says(ROW)).not.toContain("Carlos");
  });

  it("Given no tech with their own share, then no such line", async () => {
    world.members = [owner(), tech("Carlos"), tech("Dani")];

    await show();

    expect(says(ROW)).toContain("35% of each job, after parts");
    expect(says(ROW)).not.toMatch(/set share/i);
  });

  it("Given the team read failed, then the closed row shows the share and never says or hints that no one has a set share", async () => {
    world.failing.listMembers = failed("database_busy", 503);

    await show();

    expect(says(ROW)).toContain("35% of each job, after parts");
    expect(says(ROW)).not.toMatch(/\b(no one|nobody|none|no techs?|every tech|all techs)\b/i);
  });
});

describe("Tech share, open", () => {
  it('Given the row is open at 45% over a saved 35%, then it says "Your tech gets $117, you keep $143. Today it is $91 and $169."', async () => {
    await openRow();

    await typeShare("45");

    expect(says(ROW)).toContain("On a $300 job with $40 in parts");
    expect(says(ROW)).toContain("Your tech gets $117, you keep $143. Today it is $91 and $169.");
  });

  it("Given 33% is typed, then the example shows its cents", async () => {
    await openRow();

    await typeShare("33");

    expect(says(ROW)).toContain("Your tech gets $85.80, you keep $174.20.");
  });

  it('Given the row is open, then it says "Counts for jobs closed from now on" and names every active tech with their own share and percent, also one whose share equals the default', async () => {
    world.members = [
      owner(),
      tech("Carlos", { techPercent: 40 }),
      tech("Mike", { techPercent: 35 }),
      tech("Dani"),
    ];

    await openRow();

    expect(says(ROW)).toContain(FROM_NOW_ON);
    expect(says(ROW)).toMatch(/Carlos[^.]*40%/);
    expect(says(ROW)).toMatch(/Mike[^.]*35%/);
    expect(says(ROW)).not.toContain("Dani");
  });

  it("Given a turned off tech or an owner with a percent, then they are not named", async () => {
    world.members = [
      owner({ techPercent: 60 }),
      tech("Carlos", { techPercent: 40 }),
      tech("Omar", { techPercent: 50, active: false }),
      tech("Dani"),
    ];
    await show();
    const closed = says(ROW);

    await edit(ROW);

    expect(closed).toContain("Carlos has a set share, 40%");
    expect(says(ROW)).toMatch(/Carlos[^.]*40%/);
    for (const text of [closed, says(ROW)]) expect(text).not.toMatch(/Marcus|Omar|60%|50%/);
  });

  it('Given a tech with no name, then their phone shows, else "A tech"', async () => {
    world.members = [
      owner(),
      tech(null, { phone: "+13125550142", techPercent: 40 }),
      tech(null, { techPercent: 30 }),
      tech("Dani"),
    ];

    await openRow();

    expect(says(ROW)).toMatch(/312-555-0142[^.]*40%/);
    expect(says(ROW)).toMatch(/A tech\b[^.]*30%/i);
  });

  const everyTechSet = (marcus = owner()) => [
    marcus,
    tech("Carlos", { techPercent: 40 }),
    tech("Mike", { techPercent: 35 }),
    tech("Omar", { active: false }),
  ];

  it('Given every active tech has their own share and the owner takes jobs on the default, then the open row says the default counts for new invites only, never "jobs the owner does"', async () => {
    world.members = everyTechSet();

    await openRow();

    expect(says(ROW)).toContain("Every tech has a set share, so this counts for new invites only.");
    expect(says(ROW)).not.toMatch(/jobs the owner does/i);
    expect(says(ROW)).not.toContain(FROM_NOW_ON);
  });

  // Spec: agent-os/specs/2026-12-26-0230-owner-no-split-words (B690), Web: Settings, Tech share.
  it.each([
    ["was read", false],
    ["can't be read", true],
  ])(
    'Given the row is open and the team %s, then it says "When an owner does the job, there is no split."',
    async (_how, isFailing) => {
      if (isFailing) world.failing.listMembers = failed("database_busy", 503);

      await openRow();

      expect(says(ROW)).toContain("When an owner does the job, there is no split.");
    },
  );

  it.each([
    ["has their own share", { techPercent: 60 }],
    ["takes no jobs", { takesJobs: false }],
    ["is turned off", { active: false }],
  ])(
    "Given every active tech has their own share and the owner %s, then the open row says it counts for new invites only",
    async (_why, parts) => {
      world.members = everyTechSet(owner(parts));

      await openRow();

      expect(says(ROW)).toContain("so this counts for new invites only.");
      expect(says(ROW)).not.toContain(FROM_NOW_ON);
    },
  );

  it.each([
    ["was read", false],
    ["read failed", true],
  ])(
    "Given the row is open and the team %s, then it says jobs and job types with their own share keep it",
    async (_how, isFailing) => {
      if (isFailing) world.failing.listMembers = failed("database_busy", 503);

      await openRow();

      expect(says(ROW)).toContain("Jobs and job types with their own share keep it.");
    },
  );

  it("Given a share on its way, then its field is read-only and − and + are off", async () => {
    await openRow();
    await typeShare("45");
    const release = hold("setBusinessSplit");

    await save(ROW);
    const during = [
      field(ROW).readOnly,
      inRow(ROW, "Lower share")?.hasAttribute("disabled"),
      inRow(ROW, "Raise share")?.hasAttribute("disabled"),
    ];
    await release();

    expect(during).toEqual([true, true, true]);
  });

  it("Given the team read failed, then the open row says techs with a set share keep it, and never that there are none", async () => {
    world.failing.listMembers = failed("database_busy", 503);

    await openRow();

    expect(says(ROW)).toMatch(/techs? with a set share[^.]*keep/i);
    expect(says(ROW)).not.toMatch(/\b(no one|nobody|none|no techs?|every tech|all techs)\b/i);
  });

  it.each([
    ["37", "Raise share", "+", "42"],
    ["98", "Raise share", "+", "100"],
    ["3", "Lower share", "−", "0"],
  ])("Given %s%%, when %s (%s) is pressed, then %s%%", async (from, button, _sign, to) => {
    await openRow();
    await typeShare(from);

    await press(inRow(ROW, button));

    expect(share()).toBe(to);
    expect(writes()).toEqual([]);
  });

  it.each(["", "37.5", "-1", "101"])(
    'Given blank, "37.5", "-1" or "101" is typed ("%s"), then the line asks for a whole number from 0 to 100, no example shows and Save sends nothing',
    async (typed) => {
      await openRow();
      await typeShare(typed);

      await save(ROW);

      expect(lineUnder(field(ROW))).toMatch(/whole number from 0 to 100/i);
      expect(says(ROW)).not.toContain("Your tech gets");
      expect(isOpen(ROW)).toBe(true);
      expect(writes()).toEqual([]);
    },
  );

  it("Given 45%, when Save is pressed, then one `setBusinessSplit` with 45 is sent, no `setMemberPercent`, and the row says 45%", async () => {
    await openRow();
    await typeShare("45");

    await save(ROW);

    expect(writes()).toEqual([
      {
        id: "setBusinessSplit",
        input: { params: { businessId: A }, body: { defaultTechPercent: 45 } },
      },
    ]);
    expect(isOpen(ROW)).toBe(false);
    expect(says(ROW)).toContain("45% of each job, after parts");
  });

  it("Given the share save fails, then the row stays open with 45% and still says today's share is 35%", async () => {
    world.failing.setBusinessSplit = failed("database_busy", 503);
    await openRow();
    await typeShare("45");

    await save(ROW);

    expect(callsOf("setBusinessSplit")).toHaveLength(1);
    expect(isOpen(ROW)).toBe(true);
    expect(share()).toBe("45");
    // 35% of the example, said as money.
    expect(says(ROW)).toContain("Today it is $91 and $169.");
    expect(says(ROW)).toContain("That didn't save. Try again.");
  });
});

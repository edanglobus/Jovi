// Settings, Job types (B475): the tech share, adding, and stop offering. The share is money.
// Spec: agent-os/specs/2026-12-23-0018-web-settings-job-types (Tech share, Add, Stop offering, and
// the saves of Get started).
// Assumed markup: test/settings-page.fake.tsx and test/job-types.fake.tsx.
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cells,
  check,
  choices,
  fromField,
  isOff,
  isPicked,
  nameField,
  openButton,
  panel,
  panelSays,
  panelTitle,
  percentField,
  pick,
  rowOf,
  rows,
  toField,
  values,
} from "../../../test/job-types.fake";
import {
  A,
  callsOf,
  failed,
  hold,
  lineUnder,
  named,
  noConnection,
  open,
  press,
  pressEscape,
  settle,
  setUp,
  shown,
  tearDown,
  type,
  words,
  world,
  writes,
} from "../../../test/settings-page.fake";
import * as pages from ".";

vi.mock("../../api", async () => (await import("../../../test/settings-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/settings-page.fake")).fakeAuth);
vi.mock("../../config", async () => (await import("../../../test/settings-page.fake")).fakeConfig);

const HEATER = "Water heater";
const STOP = "Stop offering this job type";
const show = () => open(pages, "/settings/job-types");
const heater = () => {
  const [first] = world.jobTypes[A] ?? [];
  if (!first) throw new Error("no job type");
  return first;
};
const openRow = async () => {
  await show();
  await press(openButton(HEATER));
};
const addButton = () => named(document.body, "Add job type");
const openAdd = async () => {
  await show();
  await press(addButton());
};
const save = () => press(named(panel(), "Save"));
const cancel = () => press(named(panel(), "Cancel"));
const ownShare = async (percent: string) => {
  await pick("Own share");
  await type(percentField(), percent);
};
const percentsSent = () =>
  callsOf("setJobTypePercent").map((one) => [one.params?.jobTypeId, one.body?.techPercent]);
const addKeys = () => callsOf("addJobType").map((one) => one.idempotencyKey);
const names = () => (world.jobTypes[A] ?? []).map((one) => one.name);

beforeEach(setUp);
afterEach(tearDown);

describe("Job types, tech share", () => {
  it('Given a type with no own share, then Business default is picked and says "35% now", and techs with a set share keep theirs', async () => {
    await openRow();

    expect(isPicked("Business default")).toBe(true);
    expect(isPicked("Own share")).toBe(false);
    expect(panelSays()).toContain("35% now");
    expect(panelSays()).toMatch(/techs? with a set share[^.]*keep/i);
  });

  it("Given Own share is picked, then the percent starts at the default, and it says it also counts for techs with a set share", async () => {
    await openRow();

    await pick("Own share");

    expect(values()[3]).toBe("35");
    expect(panelSays()).toMatch(/also counts for techs with a set share/i);
  });

  it.each(["Business default", "Own share"])(
    "Given either choice, then it says it counts for jobs closed from now on and a job with its own share keeps it (%s)",
    async (name) => {
      await openRow();

      await pick(name);

      expect(panelSays()).toMatch(/counts for jobs closed from now on/i);
      expect(panelSays()).toMatch(/job with its own share keeps it/i);
    },
  );

  it("Given 25% is typed, when Save is pressed, then one `setJobTypePercent` sends 25 and no `editJobType` is sent", async () => {
    const { id } = heater();
    await openRow();
    await ownShare("25%");

    await save();

    expect(writes()).toEqual([
      {
        id: "setJobTypePercent",
        input: { params: { jobTypeId: id }, body: { businessId: A, techPercent: 25 } },
      },
    ]);
    expect(cells(HEATER)[2]).toMatch(/25%\s*Own share/);
  });

  it('Given an own share of 25%, when Business default is picked and saved, then null is sent and the row says "Business default"', async () => {
    world.shares[heater().id] = 25;
    await openRow();
    await pick("Business default");

    await save();

    expect(percentsSent().map(([, percent]) => percent)).toEqual([null]);
    expect(cells(HEATER)[2]).toMatch(/35%\s*Business default/);
  });

  it('Given an own share equal to the default is saved, then the number is sent and the row says "Own share"', async () => {
    await openRow();
    await pick("Own share");

    await save();

    expect(percentsSent().map(([, percent]) => percent)).toEqual([35]);
    expect(cells(HEATER)[2]).toMatch(/35%\s*Own share/);
  });

  it.each(["", "37.5", "-1", "101"])(
    'Given blank, "37.5", "-1" or "101", when Save is pressed, then the line asks for a whole percent from 0 to 100 and nothing is sent ("%s")',
    async (typed) => {
      await openRow();
      await ownShare(typed);

      await save();

      expect(lineUnder(percentField())).toMatch(/whole (percent|number)[^.]*0 to 100/i);
      expect(writes()).toEqual([]);
    },
  );

  it("Given a new name and a new share, when the edit answers a new id, then the share is sent to the new id", async () => {
    const old = heater().id;
    world.inUse.add(old);
    await openRow();
    await type(nameField(), "Boiler");
    await ownShare("25");

    await save();

    expect(heater().id).not.toBe(old);
    expect(writes().map((one) => one.id)).toEqual(["editJobType", "setJobTypePercent"]);
    expect(percentsSent()).toEqual([[heater().id, 25]]);
  });

  it("Given the edit is saved and the share fails, then the panel says which was saved, and Save again sends only the share", async () => {
    world.inUse.add(heater().id);
    world.failing.setJobTypePercent = failed("database_busy", 503);
    await openRow();
    await type(nameField(), "Boiler");
    await ownShare("25");
    await save();
    const said = panelSays();
    delete world.failing.setJobTypePercent;

    await save();

    expect(said).toMatch(/saved/i);
    expect(said).toMatch(/share[^.]*(not|n.t)\b/i);
    expect(callsOf("editJobType")).toHaveLength(1);
    expect(percentsSent()).toEqual([
      [heater().id, 25],
      [heater().id, 25],
    ]);
    expect(panel()).toBeNull();
  });

  it("Given the type's percent couldn't be read, then the panel says so with Try again in place of the choices, and Save never sends a share", async () => {
    world.failing.listJobTypePercents = failed("database_busy", 503);
    await openRow();
    const said = panelSays();
    const before = { choices: choices().length, again: named(panel(), "Try again") !== undefined };
    await type(nameField(), "Boiler");

    await save();

    expect(said).toMatch(/couldn.t load/i);
    expect(before).toEqual({ choices: 0, again: true });
    expect(writes().map((one) => one.id)).toEqual(["editJobType"]);
  });
});

/** A 200 whose body couldn't be read: the client answers a failure with the status. */
const unreadable = failed("internal_error", 200);

describe("Job types, a share whose answer was lost", () => {
  it("Given a lost answer to a share, when the choice goes back to the old one and Save is pressed, then the old one is sent again", async () => {
    const { id } = heater();
    world.lost.add("setJobTypePercent");
    await openRow();
    await ownShare("25");
    await save();
    const kept = world.shares[id];
    await pick("Business default");

    await save();

    expect(kept).toBe(25);
    expect(percentsSent()).toEqual([
      [id, 25],
      [id, null],
    ]);
    expect(world.shares[id]).toBeUndefined();
    expect(panel()).toBeNull();
    expect(cells(HEATER)[2]).toMatch(/35%\s*Business default/);
  });

  it("Given a lost answer to the share of an added type, when Business default is picked and saved, then null is sent to the added id", async () => {
    world.lost.add("setJobTypePercent");
    await openAdd();
    await type(nameField(), "Sump pump");
    await ownShare("25");
    await save();
    const said = panelSays();
    await pick("Business default");

    await save();

    const id = world.jobTypes[A]?.at(-1)?.id ?? "";
    expect(said).toMatch(/job type is saved/i);
    expect(said).toMatch(/share may have been saved/i);
    expect(said).not.toMatch(/didn.t save/i);
    expect(callsOf("addJobType")).toHaveLength(1);
    expect(percentsSent()).toEqual([
      [id, 25],
      [id, null],
    ]);
    expect(world.shares[id]).toBeUndefined();
  });

  it.each([
    ["no answer", noConnection],
    ["an answer that can't be read", unreadable],
  ])(
    "Given a lost answer to a share, then the panel says it may have been saved, not that it didn't save (%s)",
    async (_how, answer) => {
      world.failing.setJobTypePercent = answer;
      await openRow();
      await ownShare("25");
      await save();
      const alone = panelSays();
      await type(nameField(), "Boiler");

      await save();

      expect(alone).toMatch(/share may have been saved/i);
      expect(panelSays()).toMatch(/name and price are saved[^.]*\.[^.]*share may have been saved/i);
      expect(`${alone} ${panelSays()}`).not.toMatch(/didn.t save/i);
    },
  );

  it.each([
    ["an answer that can't be read", [unreadable]],
    ["a gateway that gave up", [failed("service_unavailable", 504)]],
    ["a refusal of the second try", [noConnection, failed("rate_limited", 429)]],
  ])(
    "Given a share that may be saved, then going back to the old choice still sends it (%s)",
    async (_how, answers) => {
      await openRow();
      await ownShare("25");
      for (const answer of answers) {
        world.failing.setJobTypePercent = answer;
        await save();
      }
      delete world.failing.setJobTypePercent;
      await pick("Business default");

      await save();

      expect(percentsSent().at(-1)).toEqual([heater().id, null]);
      expect(percentsSent()).toHaveLength(answers.length + 1);
      expect(panel()).toBeNull();
    },
  );

  it("Given a lost answer to a share and the shares can't be read again, then the row and the opened panel don't show the old share", async () => {
    world.lost.add("setJobTypePercent");
    await openRow();
    await ownShare("25");
    world.failing.listJobTypePercents = noConnection;
    await save();
    await cancel();
    const row = cells(HEATER)[2];

    await press(openButton(HEATER));

    expect(row).toMatch(/couldn.t load/i);
    expect(choices()).toHaveLength(0);
    expect(named(panel(), "Try again")).toBeDefined();
  });

  it("Given a 404 to a share and the type was changed, then the panel says it changed and Save is off", async () => {
    await openRow();
    await ownShare("25");
    world.jobTypes[A] = [
      { ...heater(), id: "0193b6a0-7c00-7000-8000-0000000000f1" },
      ...(world.jobTypes[A] ?? []).slice(1),
    ];

    await save();
    await save();

    expect(panelSays()).toMatch(/was changed/i);
    expect(isOff(named(panel(), "Save"))).toBe(true);
    expect(percentsSent()).toHaveLength(1);
  });
});

describe("Job types, add", () => {
  const fill = async (name: string) => {
    await openAdd();
    await type(nameField(), name);
  };

  it("Given Add job type is pressed, then the same panel opens empty on Business default, with no Stop offering", async () => {
    await openAdd();

    expect(panelTitle()).toBe("Add job type");
    expect(values()).toEqual(["", "", ""]);
    expect(isPicked("Business default")).toBe(true);
    expect(panelSays()).not.toContain("Stop offering");
  });

  it("Given a name and prices, when Save is pressed, then `addJobType` sends them with icon `wrench` and 60 minutes, no share is sent, and the new row is last", async () => {
    await fill("Sump pump");
    await type(fromField(), "80");
    await type(toField(), "120.50");

    await save();

    expect(callsOf("addJobType")).toEqual([
      {
        body: {
          businessId: A,
          name: "Sump pump",
          icon: "wrench",
          durationMinutes: 60,
          priceMinCents: 8_000,
          priceMaxCents: 12_050,
        },
        idempotencyKey: expect.stringMatching(/.+/),
      },
    ]);
    expect(percentsSent()).toEqual([]);
    expect(panel()).toBeNull();
    expect(words(rows().at(-1))).toContain("Sump pump");
  });

  it("Given an own share, then it is sent by `setJobTypePercent` to the added id", async () => {
    await fill("Sump pump");
    await ownShare("25");

    await save();

    const added = world.jobTypes[A]?.at(-1);
    expect(percentsSent()).toEqual([[added?.id, 25]]);
  });

  it("Given a try with no answer, when Save is pressed again with the same text, then the same Idempotency-Key is sent", async () => {
    world.lost.add("addJobType");
    await fill("Sump pump");
    await save();

    await save();

    const [first, second] = addKeys();
    expect(second).toBe(first);
    expect(names().filter((name) => name === "Sump pump")).toHaveLength(1);
    expect(panel()).toBeNull();
  });

  it("Given a refused name, when another name is saved, then the same key is sent and it is added", async () => {
    await fill("Drain cleaning");
    await save();
    await type(nameField(), "Sump pump");

    await save();

    const [first, second] = addKeys();
    expect(second).toBe(first);
    expect(names()).toContain("Sump pump");
    expect(panel()).toBeNull();
  });

  it("Given the API answers `idempotency_key_reused`, then the panel says the first try was saved, the list is read again and Save is off", async () => {
    world.lost.add("addJobType");
    await fill("Sump pump");
    await save();
    await type(nameField(), "Sump pumps");
    const reads = callsOf("listJobTypes").length;

    await save();

    expect(panelSays()).toMatch(/first try[^.]*saved/i);
    expect(callsOf("listJobTypes").length).toBeGreaterThan(reads);
    expect(isOff(named(panel(), "Save"))).toBe(true);
  });

  it("Given the add is saved and the share fails, when Save is pressed again, then no second add is sent, only the share", async () => {
    world.failing.setJobTypePercent = noConnection;
    await fill("Sump pump");
    await ownShare("25");
    await save();
    delete world.failing.setJobTypePercent;

    await save();

    const added = world.jobTypes[A]?.at(-1);
    expect(callsOf("addJobType")).toHaveLength(1);
    expect(percentsSent()).toEqual([
      [added?.id, 25],
      [added?.id, 25],
    ]);
    expect(panel()).toBeNull();
  });

  it("Given the panel is closed and Add job type is pressed again, then it is empty and has a new key", async () => {
    world.failing.addJobType = failed("database_busy", 503);
    await fill("Sump pump");
    await save();
    await cancel();

    await press(addButton());
    const emptied = values();
    await type(nameField(), "Sump pump");
    await save();

    const [first, second] = addKeys();
    expect(emptied).toEqual(["", "", ""]);
    expect(second).toBeTruthy();
    expect(second).not.toBe(first);
  });

  it("Given `job_types_full`, then the panel says the business has the most job types it can have", async () => {
    world.failing.addJobType = failed("job_types_full", 409);
    await fill("Sump pump");

    await save();

    expect(panelSays()).toMatch(/most job types it can have/i);
  });
});

describe("Job types, stop offering", () => {
  const ask = async () => {
    await openRow();
    await press(named(panel(), STOP));
  };
  const stop = () => named(check(), "Stop offering");

  it.each(["Keep it", "Escape"])(
    "Given Stop offering this job type, then a dialog asks first and nothing is sent; Keep it or Escape closes only the dialog (%s)",
    async (way) => {
      await ask();
      const asked = words(check());

      if (way === "Escape") await pressEscape(check() as HTMLElement);
      else await press(named(check(), way));

      expect(asked).toContain("Stop offering Water heater?");
      expect(check()).toBeNull();
      expect(panelTitle()).toBe(HEATER);
      expect(writes()).toEqual([]);
    },
  );

  it("Given the dialog, then it says new jobs can't use it, open and past jobs keep it, and to offer it again it must be added again", async () => {
    await ask();

    expect(words(check())).toMatch(/new jobs can.t use it/i);
    expect(words(check())).toMatch(/open jobs/i);
    expect(words(check())).toMatch(/past jobs/i);
    expect(words(check())).toMatch(/keep/i);
    expect(words(check())).toMatch(/add it again/i);
  });

  it.each([
    ["custom fields", [{ key: "tank", label: "Tank", type: "text" as const, required: false }]],
    ["none", []],
  ])(
    "Given a type with custom fields, then it also says they don't come back; given none, then not (%s)",
    async (_how, fields) => {
      heater().fields = fields;

      await ask();

      expect(/(don.t|won.t|do not|will not) come back/i.test(words(check()))).toBe(
        fields.length > 0,
      );
      expect(check()).not.toBeNull();
    },
  );

  it("Given Stop offering, when pressed twice, then one `archiveJobType` is sent, the dialog and the panel close, the row is gone and the focus is on Add job type", async () => {
    const { id } = heater();
    await ask();
    const release = hold("archiveJobType");
    const button = stop();

    act(() => {
      button?.click();
      button?.click();
    });
    await settle();
    await release();

    expect(writes()).toEqual([
      { id: "archiveJobType", input: { params: { jobTypeId: id }, body: { businessId: A } } },
    ]);
    expect(check()).toBeNull();
    expect(panel()).toBeNull();
    expect(shown()).not.toContain(HEATER);
    expect(document.activeElement).toBe(addButton());
  });

  it("Given another row was open before, when Stop offering is done, then the focus is on Add job type, not on that row", async () => {
    await show();
    await press(openButton("Drain cleaning"));
    await cancel();
    await press(openButton(HEATER));
    await press(named(panel(), STOP));

    await press(stop());

    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(addButton());
  });

  it("Given it fails, then the dialog stays and says so", async () => {
    world.failing.archiveJobType = failed("database_busy", 503);
    await ask();

    await press(stop());

    expect(words(check())).toMatch(/didn.t|couldn.t|try again/i);
  });

  it("Given a 404, then the list is read again: a type that is gone closes the panel", async () => {
    await ask();
    world.jobTypes[A] = (world.jobTypes[A] ?? []).slice(1);
    const reads = callsOf("listJobTypes").length;

    await press(stop());

    expect(callsOf("listJobTypes").length).toBeGreaterThan(reads);
    expect(check()).toBeNull();
    expect(panel()).toBeNull();
  });

  it("Given a 404, then the list is read again: one that is still there says it changed", async () => {
    world.failing.archiveJobType = failed("not_found", 404);
    await ask();
    const reads = callsOf("listJobTypes").length;

    await press(stop());

    expect(callsOf("listJobTypes").length).toBeGreaterThan(reads);
    expect(check()).toBeNull();
    expect(panelSays()).toMatch(/changed/i);
    expect(isOff(named(panel(), "Save"))).toBe(true);
  });
});

describe("Job types and Get started", () => {
  const KEY = ["dashboard", "get-started", A];
  const saves: [string, () => Promise<void>][] = [
    [
      "name",
      async () => {
        await press(openButton(HEATER));
        await type(nameField(), "Boiler");
        await save();
      },
    ],
    [
      "price",
      async () => {
        await press(openButton(HEATER));
        await type(toField(), "300");
        await save();
      },
    ],
    [
      "share",
      async () => {
        await press(openButton(HEATER));
        await ownShare("25");
        await save();
      },
    ],
    [
      "add",
      async () => {
        await press(addButton());
        await type(nameField(), "Sump pump");
        await save();
      },
    ],
    [
      "stop",
      async () => {
        await press(openButton(HEATER));
        await press(named(panel(), STOP));
        await press(named(check(), "Stop offering"));
      },
    ],
  ];

  it.each(saves)(
    "Given a saved name, price, share, add or stop here, when Today opens, then Get started is read again from the API (%s)",
    async (_what, change) => {
      const client = await show();
      client.setQueryData(KEY, { show: true });

      await change();

      expect(writes()).toHaveLength(1);
      expect(client.getQueryState(KEY)?.isInvalidated).toBe(true);
      expect(rowOf("Drain cleaning")).toBeDefined();
    },
  );

  it("Given Save with nothing changed, then no write is sent, so the step stays as the API says", async () => {
    const client = await show();
    client.setQueryData(KEY, { show: true });
    await press(openButton(HEATER));

    await save();

    expect(writes()).toEqual([]);
    expect(panel()).toBeNull();
    expect(client.getQueryState(KEY)?.isInvalidated).toBe(false);
  });
});

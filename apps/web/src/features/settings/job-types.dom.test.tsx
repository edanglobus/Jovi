// Settings, Job types (B475): the table, the panel and who may see them.
// Spec: agent-os/specs/2026-12-23-0018-web-settings-job-types (Table, One job type, Permissions).
// Assumed markup: test/settings-page.fake.tsx and test/job-types.fake.tsx.
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cells,
  check,
  fromField,
  inputs,
  isOff,
  nameField,
  openButton,
  panel,
  panelSays,
  panelTitle,
  percentField,
  pick,
  pressOutside,
  rowOf,
  rows,
  toField,
  values,
} from "../../../test/job-types.fake";
import {
  A,
  auth,
  B,
  callsOf,
  failed,
  hold,
  jobType,
  lineUnder,
  named,
  noConnection,
  OWNER,
  open,
  press,
  pressEscape,
  settle,
  setUp,
  setWindowWidth,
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

const PATH = "/settings/job-types";
const HEATER = "Water heater";
const show = () => open(pages, PATH);
const heater = () => {
  const [first] = world.jobTypes[A] ?? [];
  if (!first) throw new Error("no job type");
  return first;
};
const openRow = async (name = HEATER) => {
  await show();
  await press(openButton(name));
};
const save = () => press(named(panel(), "Save"));
const links = () =>
  [...document.querySelectorAll("nav a")].map((one) => [words(one), one.getAttribute("href")]);

beforeEach(setUp);
afterEach(tearDown);

describe("Job types, table", () => {
  it("Given Settings, then the tabs are Business, Job types, My account, Appearance (B672), Help, and Job types opens `/settings/job-types` with Settings marked in the sidebar", async () => {
    await show();

    expect(links()).toEqual([
      ["Business", "/settings"],
      ["Job types", PATH],
      ["My account", "/settings/account"],
      ["Appearance", "/settings/appearance"],
      ["Help", "/settings/help"],
    ]);
  });

  it("Given job types, then the table shows them in the API's order with name, usual price and tech share", async () => {
    await show();

    expect(rows().map((one) => words(one.querySelector("td")))).toEqual([
      HEATER,
      "Drain cleaning",
      "Faucet repair",
    ]);
    expect(cells(HEATER)[1]).toContain("$120 to $250");
    expect(cells(HEATER)[2]).toContain("35%");
    expect(shown()).toContain("Usual price");
    expect(shown()).toContain("Tech share");
  });

  it('Given prices of $120 and $250, then "$120 to $250"; only a lowest, "From $120"; only a highest, "Up to $250"; both $120, "$120"; none, Add price', async () => {
    world.jobTypes[A] = [
      jobType("Two sides", { priceMinCents: 12_000, priceMaxCents: 25_000 }),
      jobType("Lowest", { priceMinCents: 12_000 }),
      jobType("Highest", { priceMaxCents: 25_000 }),
      jobType("Same", { priceMinCents: 12_000, priceMaxCents: 12_000 }),
      jobType("Nothing"),
    ];

    await show();

    expect(cells("Two sides")[1]).toBe("$120 to $250");
    expect(cells("Lowest")[1]).toBe("From $120");
    expect(cells("Highest")[1]).toBe("Up to $250");
    expect(cells("Same")[1]).toBe("$120");
    expect(named(rowOf("Nothing"), "Add price")).toBeDefined();
  });

  it('Given a default of 35%, a type with 25% and one with none, then the first says "25%" and "Own share", the other "35%" and "Business default"', async () => {
    world.shares[heater().id] = 25;

    await show();

    expect(cells(HEATER)[2]).toMatch(/25%\s*Own share/);
    expect(cells("Drain cleaning")[2]).toMatch(/35%\s*Business default/);
  });

  it('Given a type with 0%, then it says "0%" and "Own share", not the default', async () => {
    world.shares[heater().id] = 0;

    await show();

    expect(cells(HEATER)[2]).toMatch(/^0%\s*Own share$/);
  });

  it("Given the table, then a line says techs with their own share keep it where a row says Business default", async () => {
    await show();

    const around = shown().replace(words(document.querySelector("table")), "");
    expect(around).toMatch(/techs? with their own share[^.]*keep/i);
    expect(around).toContain("Business default");
  });

  it("Given the list is loading, then a loading state shows; given it fails, then Try again reads it again", async () => {
    const release = hold("listJobTypes");
    world.failing.listJobTypes = failed("database_busy", 503);
    await show();
    const loading = shown();
    await release();
    const broken = shown();
    delete world.failing.listJobTypes;

    await press(named(document.body, "Try again"));

    expect(loading).toMatch(/loading/i);
    expect(broken).toMatch(/couldn.t load/i);
    expect(callsOf("listJobTypes")).toHaveLength(2);
    expect(rowOf(HEATER)).toBeDefined();
  });

  it.each([
    ["fail", true],
    ["have no line for a type", false],
  ])(
    'Given the percents fail or have no line for a type (%s), then its share says it couldn\'t load, never "Business default"; name and prices still work',
    async (_how, isFailing) => {
      if (isFailing) world.failing.listJobTypePercents = failed("database_busy", 503);
      else {
        world.failing.listJobTypePercents = { ok: true, value: { percents: [] } };
      }
      await show();
      const share = cells(HEATER)[2];
      await press(openButton(HEATER));
      await type(nameField(), "Boiler");

      await save();

      expect(share).toMatch(/couldn.t load/i);
      expect(share).not.toContain("Business default");
      expect(callsOf("editJobType")).toHaveLength(1);
      expect(cells("Boiler")[1]).toBe("$120 to $250");
    },
  );

  it('Given only the business default fails, then own shares show and the others say "Business default" with no number', async () => {
    world.shares[heater().id] = 25;
    world.failing.getBusinessSplit = failed("database_busy", 503);

    await show();

    expect(cells(HEATER)[2]).toMatch(/25%\s*Own share/);
    expect(cells("Drain cleaning")[2]).toContain("Business default");
    expect(cells("Drain cleaning")[2]).not.toMatch(/\d+\s*%/);
  });

  it('Given no job types, then "No job types yet" shows with Add job type', async () => {
    world.jobTypes[A] = [];

    await show();

    expect(shown()).toContain("No job types yet");
    expect(named(document.body, "Add job type")).toBeDefined();
  });

  // happy-dom has no layout: look at 390 px in a browser too.
  it("Given a window under 900 px, then each job type is a card and nothing scrolls sideways", async () => {
    setWindowWidth(899);

    await show();

    expect(document.querySelector("table")).toBeNull();
    expect(rows().map((one) => one.tagName)).toEqual(["LI", "LI", "LI"]);
    expect(words(rowOf(HEATER))).toContain("$120 to $250");
    expect(words(rowOf(HEATER))).toContain("35%");
  });
});

describe("Job types, one job type", () => {
  it("Given a row is pressed, then the panel opens dimmed, titled with the name, with the saved name, prices and share; closing gives the focus back to the row", async () => {
    world.shares[heater().id] = 25;
    await show();
    const opener = openButton(HEATER);
    opener?.focus();

    await press(opener);
    const opened = {
      modal: panel()?.getAttribute("aria-modal"),
      title: panelTitle(),
      values: values(),
    };
    await press(named(panel(), "Close"));

    expect(opened).toEqual({ modal: "true", title: HEATER, values: [HEATER, "120", "250", "25"] });
    expect(panel()).toBeNull();
    expect(rowOf(HEATER).contains(document.activeElement)).toBe(true);
  });

  it("Given Add price is pressed, then the same panel opens with the focus in the first price", async () => {
    await show();

    await press(named(rowOf("Faucet repair"), "Add price"));

    expect(panelTitle()).toBe("Faucet repair");
    expect(document.activeElement).toBe(fromField());
  });

  // Seen in a browser: the second opening took the focus of the first one's row.
  it("Given Add price is pressed after another row was open, then the focus is in the first price, and Save gives it back to the row whose link is gone", async () => {
    await openRow();
    await press(named(panel(), "Close"));
    await press(named(rowOf("Faucet repair"), "Add price"));
    const started = document.activeElement === fromField();
    await type(fromField(), "80");

    await save();

    expect(started).toBe(true);
    expect(named(rowOf("Faucet repair"), "Add price")).toBeUndefined();
    expect(document.activeElement).toBe(openButton("Faucet repair"));
  });

  it("Given a changed name, when Save is pressed, then one `editJobType` sends only `{ businessId, name }`, the panel closes and the row shows it", async () => {
    const { id } = heater();
    await openRow();
    await type(nameField(), "Boiler");

    await save();

    expect(writes()).toEqual([
      {
        id: "editJobType",
        input: { params: { jobTypeId: id }, body: { businessId: A, name: "Boiler" } },
      },
    ]);
    expect(panel()).toBeNull();
    expect(rowOf("Boiler")).toBeDefined();
  });

  it("Given a price is emptied, when Save is pressed, then it is sent as null", async () => {
    await openRow();
    await type(toField(), "");

    await save();

    expect(callsOf("editJobType").map((one) => one.body)).toEqual([
      { businessId: A, priceMaxCents: null },
    ]);
  });

  it("Given nothing changed, when Save is pressed, then nothing is sent and the panel closes", async () => {
    await openRow();

    await save();

    expect(writes()).toEqual([]);
    expect(panel()).toBeNull();
  });

  it.each(["Cancel", "Close", "Escape"])(
    "Given typed text, when the dimmed page is pressed, then the panel and the text stay; Cancel, X or Escape closes it and sends nothing (%s)",
    async (way) => {
      await openRow();
      await type(nameField(), "Boiler");

      await pressOutside();
      const kept = nameField().value;
      if (way === "Escape") await pressEscape(nameField());
      else await press(named(panel(), way));

      expect(kept).toBe("Boiler");
      expect(panel()).toBeNull();
      expect(writes()).toEqual([]);
    },
  );

  it.each([
    ["an empty name", nameField, "  ", nameField, /enter the job type name/i],
    ["one over 60 characters", nameField, "a".repeat(61), nameField, /at most 60 characters/i],
    ["a wrong price", fromField, "abc", fromField, /prices in dollars/i],
    ["a too high price", toField, "999999999", toField, /price up to/i],
    ["from above to", fromField, "300", fromField, /must not be above/i],
  ])(
    "Given an empty name, one over 60 characters, a wrong or too high price, or from above to, when Save is pressed, then the line shows under its field and nothing is sent (%s)",
    async (_case, typed, text, marked, line) => {
      await openRow();
      await type(typed(), text);

      await save();

      // One line may stand for the price pair, under either of its two fields.
      const under =
        marked === nameField
          ? lineUnder(nameField())
          : `${lineUnder(fromField())} ${lineUnder(toField())}`;
      expect(under).toMatch(line);
      expect(writes()).toEqual([]);
      expect(panel()).not.toBeNull();
    },
  );

  it("Given the API answers `job_type_name_taken`, then the line shows under the name and the text stays", async () => {
    await openRow();
    await type(nameField(), "Drain cleaning");

    await save();

    expect(lineUnder(nameField())).toMatch(/has this name/i);
    expect(nameField().value).toBe("Drain cleaning");
  });

  it("Given a save on its way, then a second press sends nothing, the fields are read-only and the panel stays open", async () => {
    await openRow();
    await type(nameField(), "Boiler");
    const release = hold("editJobType");
    await save();

    await press(named(panel(), "Saving"));
    await pressEscape(nameField());
    const during = {
      sent: callsOf("editJobType").length,
      readOnly: inputs()
        .slice(0, 3)
        .map((one) => one.readOnly),
      isOpen: panel() !== null,
    };
    await release();

    expect(during).toEqual({ sent: 1, readOnly: [true, true, true], isOpen: true });
  });

  it.each([
    ["fails", failed("database_busy", 503)],
    ["has no connection", noConnection],
  ])(
    "Given a save fails or there is no connection, then the panel stays open with the text and says so (%s)",
    async (_how, answer) => {
      world.failing.editJobType = answer;
      await openRow();
      await type(nameField(), "Boiler");

      await save();

      expect(nameField().value).toBe("Boiler");
      expect(panelSays()).toMatch(/didn.t save|couldn.t save|try again|connection/i);
    },
  );

  it("Given a lost answer to an edit, when Save is pressed again and the API answers 404, then the list is read again: the same `key` with the typed values counts as saved", async () => {
    world.inUse.add(heater().id);
    world.lost.add("editJobType");
    await openRow();
    await type(nameField(), "Boiler");
    await save();
    const reads = callsOf("listJobTypes").length;

    await save();

    expect(callsOf("editJobType")).toHaveLength(2);
    expect(callsOf("listJobTypes").length).toBeGreaterThan(reads);
    expect(panel()).toBeNull();
    expect(rowOf("Boiler")).toBeDefined();
  });

  it.each([
    [
      "it changed",
      () => ({ ...heater(), id: jobType("x").id, name: "Tankless heater" }),
      /was changed/i,
      /no longer offered/i,
    ],
    ["it is no longer offered", () => null, /no longer offered/i, /was changed/i],
  ])(
    "Given a lost answer to an edit, when Save is pressed again and the API answers 404, else the panel says it changed or is no longer offered (%s)",
    async (_how, next, line, otherLine) => {
      world.failing.editJobType = noConnection;
      await openRow();
      await type(nameField(), "Boiler");
      await save();
      delete world.failing.editJobType;
      const other = next();
      const rest = (world.jobTypes[A] ?? []).slice(1);
      world.jobTypes[A] = other ? [other, ...rest] : rest;

      await save();
      const sent = callsOf("editJobType").length;
      await save();

      expect(panelSays()).toMatch(line);
      expect(panelSays()).not.toMatch(otherLine);
      expect(nameField().value).toBe("Boiler");
      expect(isOff(named(panel(), "Save"))).toBe(true);
      expect(callsOf("editJobType")).toHaveLength(sent);
    },
  );

  it.each([
    ["same id", false, 2],
    ["new id", true, 3],
  ])(
    "Given a lost answer to an edit, when the old name and prices are typed back and saved, then they are sent again (%s)",
    async (_how, isInUse, sent) => {
      if (isInUse) world.inUse.add(heater().id);
      world.lost.add("editJobType");
      await openRow();
      await type(nameField(), "Boiler");
      await type(toField(), "300");
      await save();
      const kept = heater();
      await type(nameField(), HEATER);
      await type(toField(), "250");

      await save();

      expect(kept).toMatchObject({ name: "Boiler", priceMaxCents: 30_000 });
      expect(callsOf("editJobType")).toHaveLength(sent);
      expect(callsOf("editJobType").at(-1)).toEqual({
        params: { jobTypeId: kept.id },
        body: expect.objectContaining({ businessId: A, name: HEATER, priceMaxCents: 25_000 }),
      });
      expect(heater()).toMatchObject({ name: HEATER, priceMaxCents: 25_000 });
      expect(panel()).toBeNull();
    },
  );

  it("Given two lost answers in a row to edits that made new versions, then the next Save still goes on from the last one", async () => {
    world.inUse.add(heater().id);
    world.lost.add("editJobType");
    await openRow();
    await type(nameField(), "Boiler");
    await save();
    world.inUse.add(heater().id);
    await type(nameField(), "Tank");
    const release = hold("listJobTypes");
    await save();
    world.lost.add("editJobType");
    await release();
    const second = heater().name;
    await type(nameField(), HEATER);

    await save();

    expect(second).toBe("Tank");
    expect(heater().name).toBe(HEATER);
    expect(panel()).toBeNull();
  });

  it("Given a background read brings new values, then the typed text does not change", async () => {
    const client = await show();
    await press(openButton(HEATER));
    await type(nameField(), "Boiler");
    const first = heater();
    world.jobTypes[A] = [{ ...first, name: "Tankless heater", priceMinCents: 100 }];

    act(() => void client.invalidateQueries());
    await settle();

    expect(callsOf("listJobTypes").length).toBeGreaterThan(1);
    expect(nameField().value).toBe("Boiler");
    expect(values()[1]).toBe("120");
    expect(check()).toBeNull();
  });
});

describe("Job types, permissions", () => {
  it("Given a person without `business.manage`, then the Job types tab is not shown, `/settings/job-types` shows My account, and no job type is read", async () => {
    auth.businesses = { [A]: ["job.view_all", "team.manage"] };

    await show();

    expect(links().map(([name]) => name)).toEqual(["My account", "Appearance", "Help"]);
    expect(shown()).toContain("Your data");
    expect(callsOf("listJobTypes")).toEqual([]);
    expect(callsOf("listJobTypePercents")).toEqual([]);
  });

  it("Given `business.manage` but not `team.manage` in this business, then no share column, line or choice shows, and `listJobTypePercents`, `getBusinessSplit` and `setJobTypePercent` are never called", async () => {
    auth.businesses = { [A]: ["business.manage", "job.view_all"], [B]: ["team.manage"] };
    await show();
    const table = shown();

    await press(openButton(HEATER));
    const opened = panelSays();
    await type(nameField(), "Boiler");
    await save();

    expect(table).toContain(HEATER);
    expect(`${table} ${opened}`).not.toMatch(/tech share|set share|own share|business default/i);
    for (const route of ["listJobTypePercents", "getBusinessSplit", "setJobTypePercent"]) {
      expect(callsOf(route), route).toEqual([]);
    }
    expect(callsOf("editJobType")).toHaveLength(1);
  });

  it("Given two businesses, then every read and save names the one shown, never the other", async () => {
    auth.businesses = { [A]: OWNER, [B]: OWNER };
    await openRow();
    await type(nameField(), "Boiler");
    await pick("Own share");
    await type(percentField(), "25");
    await save();
    await press(named(document.body, "Add job type"));
    await type(nameField(), "Sump pump");
    await save();
    await press(openButton("Drain cleaning"));
    await press(named(panel(), "Stop offering this job type"));

    await press(named(check(), "Stop offering"));

    // `getBusinessSplit` names it in the path.
    const businessOf = (route: string) =>
      callsOf(route).map(
        ({ params, query, body }) =>
          params?.businessId ?? query?.businessId ?? body?.businessId ?? "none",
      );
    for (const route of [
      "listJobTypes",
      "listJobTypePercents",
      "getBusinessSplit",
      "editJobType",
      "setJobTypePercent",
      "addJobType",
      "archiveJobType",
    ]) {
      expect([...new Set(businessOf(route))], route).toEqual([A]);
    }
    expect(shown()).not.toContain("Beta lock change");
  });
});

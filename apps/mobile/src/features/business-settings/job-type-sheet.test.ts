// Spec: agent-os/specs/2026-12-26-1635-phone-job-types-edit (B582), "The list" to "Around it", with the lines
// of B299 (agent-os/specs/2026-12-21-0230-job-type-tech-share-phone) on the share-only sheet, its Save share
// and its three outcome texts, which this sheet replaces. The real page runs on the stand-in screen over a
// fake API. Which code a failed save has: packages/shared/src/job-type-save.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  held,
  leave,
  never,
  type Page,
  seen,
  settle,
  signInAs,
  start,
} from "../../../test/screen.fake";
import {
  A,
  AC,
  B,
  buttonOf,
  dialogOf,
  type JobTypesApi,
  jobTypesApi,
  OWN,
  OWNER,
  openPage,
  sheetOf,
  signIn,
  WATER,
} from "./fake-job-types";

const look = vi.hoisted(() => ({ isNew: false }));
vi.mock("../appearance", () => ({ useIsNewLook: () => look.isNew }));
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
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../team", () => ({
  teamKeys: (businessId: string) => [["team", businessId]],
  backToBusiness: () => undefined,
}));

const AC_NAME = "AC service call";
const WATER_NAME = "Water heater repair";
const ADD = "Add job type";
const STOP = "Stop offering this job type";
const DOWN = bad("database_busy", 503);
const NO_ANSWER = bad("service_unavailable");

let api: JobTypesApi;

async function openRow(name = AC_NAME, businessId = A) {
  const page = await openPage(businessId);
  await page.press(name);
  return { page, sheet: sheetOf(page) };
}
async function openAdd() {
  const page = await openPage();
  await page.press(ADD);
  return { page, sheet: sheetOf(page) };
}
async function askStop(name = AC_NAME) {
  const opened = await openRow(name);
  await opened.page.press(STOP);
  return opened;
}
/** What was sent, by route. */
const sent = (id: string) => api.writes.filter((one) => one.id === id).map((one) => one.input);
const bodies = (id: string) => sent(id).map(({ body }) => body);
const sentIds = () => api.writes.map(({ id }) => id);
const sharesSent = () =>
  sent("setJobTypePercent").map(({ params, body }) => [params?.jobTypeId, body?.techPercent]);
const addKeys = () =>
  sent("addJobType").map((input) => (input as { idempotencyKey?: string }).idempotencyKey);
const listReads = () => api.asked("listJobTypePercents").length;
const lineOf = (page: Page, name: string) => {
  const words = page.words();
  return words[words.indexOf(name) + 1];
};
const client = () =>
  seen.client as {
    setQueryData(key: unknown[], data: unknown): void;
    getQueryState(key: unknown[]): { isInvalidated: boolean } | undefined;
    invalidateQueries(): Promise<void>;
    getQueryCache(): { getAll(): { queryKey: unknown; state: { data: unknown } }[] };
  };
const cached = () =>
  JSON.stringify(
    client()
      .getQueryCache()
      .getAll()
      .map(({ queryKey, state }) => [queryKey, state.data]),
  );

beforeEach(async () => {
  await start("2026-12-26T16:00:00.000Z");
  signInAs(seen.userId);
  signIn({ [A]: OWNER });
  api = jobTypesApi();
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("The list", () => {
  it.each([
    ["job types", () => undefined, AC_NAME],
    [
      "none yet",
      () => {
        api.world.types[A] = [];
      },
      "No job types yet",
    ],
  ])(
    "Given job types, or none yet, then Add job type shows under them (%s)",
    async (_what, prepare, last) => {
      prepare();

      const page = await openPage();

      const words = page.words();
      expect(words).toContain(last);
      expect(page.canPress(ADD)).toBe(true);
      expect(words.indexOf(ADD)).toBeGreaterThan(words.indexOf(last));
    },
  );

  // Holds before B582 too: a guard.
  it.each([
    [
      "loading",
      () => {
        api.routes.listJobTypes = never;
      },
      "Loading job types…",
    ],
    [
      "failed",
      () => {
        api.world.refuses.listJobTypes = DOWN;
      },
      "Job types didn't load",
    ],
    [
      "offline",
      () => {
        api.world.refuses.listJobTypes = NO_ANSWER;
      },
      "You're offline",
    ],
  ])("Given the list is %s, then Add job type does not show", async (_what, prepare, title) => {
    prepare();

    const page = await openPage();

    expect(page.words()).toContain(title);
    expect(page.words()).not.toContain(ADD);
  });
});

describe("Change", () => {
  it.each([
    [AC_NAME, ["$150", "$250"], "own"],
    [WATER_NAME, ["", ""], 40],
  ])(
    "Given a row is pressed, then the sheet opens titled with the name, with the saved name, prices and share (%s)",
    async (name, prices, share) => {
      const { page, sheet } = await openRow(name);

      expect(sheet.isOpen()).toBe(true);
      // Its row, the sheet's title and the name field.
      expect(page.words().filter((word) => word === name)).toHaveLength(3);
      expect(sheet.values()).toEqual([name, ...prices]);
      expect(sheet.share()).toBe(share);
    },
  );

  it("Given a changed name, when Save is pressed, then one `editJobType` sends only `{ businessId, name }`, the sheet closes and the list is read again", async () => {
    const { page, sheet } = await openRow();
    await sheet.type("name", "AC tune-up");
    const before = listReads();

    await sheet.save();

    expect(api.writes).toEqual([
      {
        id: "editJobType",
        input: { params: { jobTypeId: AC }, body: { businessId: A, name: "AC tune-up" } },
      },
    ]);
    expect(sheet.isOpen()).toBe(false);
    expect(listReads()).toBeGreaterThan(before);
    expect(page.words()).toContain("AC tune-up");
  });

  it("Given a price is emptied, when Save is pressed, then it is sent as null", async () => {
    const { page, sheet } = await openRow();
    await sheet.type("to", "");

    await sheet.save();

    expect(bodies("editJobType")).toEqual([{ businessId: A, priceMaxCents: null }]);
    expect(lineOf(page, AC_NAME)).toMatch(/^From \$150$/);
  });

  it.each([AC_NAME, WATER_NAME])(
    "Given nothing changed, when Save is pressed, then nothing is sent and the sheet closes (%s)",
    async (name) => {
      const { sheet } = await openRow(name);
      const before = [sheet.isOpen(), sheet.isSaveOff()];

      await sheet.save();

      expect(before).toEqual([true, false]);
      expect(api.writes).toEqual([]);
      expect(sheet.isOpen()).toBe(false);
    },
  );

  it.each([
    ["an empty name", "name", "  ", /enter the job type name/i],
    ["one over 60 characters", "name", "a".repeat(61), /at most 60 characters/i],
    ["a wrong price", "from", "abc", /prices in dollars/i],
    ["a too high price", "to", "999999999", /price up to/i],
    ["from above to", "from", "300", /must not be above/i],
  ] as const)(
    "Given a wrong name or price, when Save is pressed, then the line shows under its field and nothing is sent (%s)",
    async (_what, field, text, line) => {
      const { sheet } = await openRow();
      await sheet.type(field, text);

      await sheet.save();

      // One line may stand for the pair of prices, under either of them.
      const errors =
        field === "name"
          ? [sheet.input("name")?.error]
          : [sheet.input("from")?.error, sheet.input("to")?.error];
      expect(errors.filter(Boolean).join(" ")).toMatch(line);
      expect(api.writes).toEqual([]);
      expect(sheet.input(field)?.value).toBe(text);
    },
  );

  it("Given `job_type_name_taken`, then the line shows under the name and the text stays", async () => {
    api.world.refuses.editJobType = bad("job_type_name_taken", 409);
    const { sheet } = await openRow();
    await sheet.type("name", WATER_NAME);

    await sheet.save();

    expect(sheet.input("name")).toMatchObject({
      value: WATER_NAME,
      error: expect.stringMatching(/has this name/i),
    });
  });

  it("Given a new name and a new share, when the edit answers a new id, then the share is sent to the new id", async () => {
    const { page, sheet } = await openRow();
    await sheet.type("name", "AC tune-up");
    await sheet.pickShare(1);

    await sheet.save();

    const now = api.world.types[A]?.[0];
    expect(sentIds()).toEqual(["editJobType", "setJobTypePercent"]);
    expect(now?.id).not.toBe(AC);
    expect(sharesSent()).toEqual([[now?.id, 36]]);
    expect(sheet.isOpen()).toBe(false);
    expect(lineOf(page, "AC tune-up")).toBe("$150 to $250, tech share 36%");
  });

  it("Given the edit is saved and the share fails, then the sheet says which was saved, and Save again sends only the share", async () => {
    api.world.refuses.setJobTypePercent = bad("permission_denied", 403);
    const { page, sheet } = await openRow();
    await sheet.type("name", "AC tune-up");
    await sheet.pickShare(1);
    await sheet.save();
    const said = page.text();
    const before = sentIds();
    api.world.refuses.setJobTypePercent = undefined;

    await sheet.save();

    expect(said).toMatch(/name and price are saved[^|]*share didn.t save/i);
    expect(before).toEqual(["editJobType", "setJobTypePercent"]);
    expect(sentIds()).toEqual([...before, "setJobTypePercent"]);
    expect(sheet.isOpen()).toBe(false);
  });

  // B299's "Save share" lines, on the one Save.
  it.each([
    ["a custom share", AC_NAME, 5, [AC, 40], "tech share 40%"],
    [OWN, WATER_NAME, null, [WATER, null], undefined],
  ] as const)(
    'Given only the share is changed, then one `setJobTypePercent` is sent and no `editJobType`; "Each tech\'s own share" sends null (%s)',
    async (_what, name, up, share, line) => {
      const { page, sheet } = await openRow(name);
      await sheet.pickShare(up);
      const before = listReads();

      await sheet.save();

      expect(api.writes).toEqual([
        {
          id: "setJobTypePercent",
          input: {
            params: { jobTypeId: share[0] },
            body: { businessId: A, techPercent: share[1] },
          },
        },
      ]);
      expect(listReads()).toBeGreaterThan(before);
      expect(sheet.isOpen()).toBe(false);
      expect(/tech share \d+%/.exec(lineOf(page, name) ?? "")?.[0]).toBe(line);
    },
  );

  // From B299's "Save share is off": 0% is a percent, only null is each tech's own.
  it("Given a type at 0%, when Each tech's own share is picked and saved, then null is sent", async () => {
    const [ac] = api.world.types[A] ?? [];
    if (ac) ac.percent = 0;
    const { sheet } = await openRow();
    const opened = sheet.share();
    await sheet.pickShare(null);

    await sheet.save();

    expect(opened).toBe(0);
    expect(sharesSent()).toEqual([[AC, null]]);
  });

  // From B299's "the sheet still works".
  it("Given the members read fails, when a custom share is saved, then it is sent", async () => {
    api.world.refuses.listMembers = DOWN;
    const { sheet } = await openRow();
    await sheet.pickShare(1);

    await sheet.save();

    expect(sharesSent()).toEqual([[AC, 36]]);
    expect(sheet.isOpen()).toBe(false);
  });

  it.each([
    ["fails", DOWN],
    ["gets no answer", NO_ANSWER],
  ])(
    "Given a save %s, then the sheet stays open with the text and says so",
    async (_how, answer) => {
      api.world.refuses.editJobType = answer;
      const { page, sheet } = await openRow();
      await sheet.type("name", "AC tune-up");
      await sheet.type("from", "160");

      await sheet.save();

      expect(sheet.isOpen()).toBe(true);
      expect(sheet.values()).toEqual(["AC tune-up", "160", "$250"]);
      expect(page.text()).toMatch(answer === DOWN ? /didn.t save/i : /check your connection/i);
      expect(sheet.isSaveOff()).toBe(false);
    },
  );

  // B299's three outcome texts, in the words of the new sheet.
  it.each([
    ["is refused", bad("permission_denied", 403), /didn.t save/i],
    ["fails", DOWN, /didn.t save/i],
    ["gets no answer", NO_ANSWER, /share may have been saved/i],
  ])(
    "Given a save of only the share %s, then the sheet stays open with the pick and says so",
    async (_how, answer, line) => {
      api.world.refuses.setJobTypePercent = answer;
      const { page, sheet } = await openRow();
      await sheet.pickShare(5);

      await sheet.save();

      expect(sheet.isOpen()).toBe(true);
      expect(sheet.share()).toBe(40);
      expect(page.text()).toMatch(line);
    },
  );

  it("Given a save of only the share answers 404, then the list is read again and the sheet says it changed, with Save off", async () => {
    api.world.refuses.setJobTypePercent = bad("not_found", 404);
    const { page, sheet } = await openRow();
    await sheet.pickShare(5);
    const before = api.asked("listJobTypes").length;

    await sheet.save();

    expect(api.asked("listJobTypes").length).toBeGreaterThan(before);
    expect(page.text()).toMatch(/was changed/i);
    expect(sheet.isSaveOff()).toBe(true);
  });

  it("Given a lost answer to an edit, when Save is pressed again and the API answers 404, then the list is read again: the same `key` with the typed values counts as saved", async () => {
    api.world.loses.add("editJobType");
    const { page, sheet } = await openRow();
    await sheet.type("name", "AC tune-up");
    await sheet.save();
    const isStillOpen = sheet.isOpen();
    api.world.loses.delete("editJobType");
    const before = api.asked("listJobTypes").length;

    await sheet.save();

    expect(isStillOpen).toBe(true);
    expect(sent("editJobType").map(({ params }) => params?.jobTypeId)).toEqual([AC, AC]);
    expect(api.asked("listJobTypes").length).toBeGreaterThan(before);
    expect(sheet.isOpen()).toBe(false);
    expect(page.words()).toContain("AC tune-up");
  });

  it.each([
    [
      "it changed",
      () => {
        const [ac] = api.world.types[A] ?? [];
        if (ac) Object.assign(ac, { id: B, name: "AC check" });
      },
      /was changed/i,
      /no longer offered/i,
    ],
    [
      "it is no longer offered",
      () => void api.world.types[A]?.shift(),
      /no longer offered/i,
      /was changed/i,
    ],
  ])(
    "Given a lost answer to an edit, when Save is pressed again and the API answers 404, else the sheet says it changed or is no longer offered, and Save is off (%s)",
    async (_how, meanwhile, line, otherLine) => {
      api.world.refuses.editJobType = NO_ANSWER;
      const { page, sheet } = await openRow();
      await sheet.type("name", "AC tune-up");
      await sheet.save();
      api.world.refuses.editJobType = undefined;
      meanwhile();

      await sheet.save();

      expect(page.text()).toMatch(line);
      expect(page.text()).not.toMatch(otherLine);
      expect(sheet.isSaveOff()).toBe(true);
    },
  );

  it("Given a save on its way, then a second press sends nothing, the fields are locked and the sheet stays open", async () => {
    const wait = held();
    api.world.waits.editJobType = wait.route();
    const { page, sheet } = await openRow();
    await sheet.type("name", "AC tune-up");
    const press = buttonOf(page, "Save")?.onPress as () => void;
    press();
    press();
    await settle();

    // The phone's back, and what is outside the sheet.
    for (const { onRequestClose } of page.parts("Modal")) (onRequestClose as () => void)();
    await settle();

    expect(sentIds()).toEqual(["editJobType"]);
    expect((["name", "from", "to"] as const).map((one) => sheet.input(one)?.disabled)).toEqual([
      true,
      true,
      true,
    ]);
    expect(page.parts("ShareChoices").map((one) => one.disabled)).toEqual([true]);
    expect(sheet.input("name")?.value).toBe("AC tune-up");
    wait.answer(undefined);
    await settle();
    expect(sheet.isOpen()).toBe(false);
  });

  it("Given a background read brings new values, then the typed text does not change", async () => {
    const { sheet } = await openRow();
    await sheet.type("name", "AC tune-up");
    await sheet.pickShare(1);
    const [ac] = api.world.types[A] ?? [];
    if (ac) Object.assign(ac, { name: "AC check", priceMinCents: 100, percent: 50 });

    await client().invalidateQueries();
    await settle();

    expect(sheet.values()).toEqual(["AC tune-up", "$150", "$250"]);
    expect(sheet.share()).toBe(36);
  });
});

describe("Add", () => {
  it('Given Add job type is pressed, then the sheet opens empty on "Each tech\'s own share", with no Stop offering', async () => {
    const { page, sheet } = await openAdd();

    expect(sheet.values()).toEqual(["", "", ""]);
    expect(sheet.share()).toBe("own");
    expect(page.words()).not.toContain(STOP);
  });

  it("Given a name and prices, when Save is pressed, then `addJobType` sends them with icon `wrench` and 60 minutes, and no share is sent", async () => {
    const { page, sheet } = await openAdd();
    await sheet.type("name", "Safe opening");
    await sheet.type("from", "95");
    await sheet.type("to", "150.50");

    await sheet.save();

    expect(sentIds()).toEqual(["addJobType"]);
    expect(bodies("addJobType")).toEqual([
      {
        businessId: A,
        name: "Safe opening",
        priceMinCents: 9_500,
        priceMaxCents: 15_050,
        icon: "wrench",
        durationMinutes: 60,
      },
    ]);
    expect(sheet.isOpen()).toBe(false);
    expect(page.words()).toContain("Safe opening");
  });

  it("Given a custom share, then it is sent to the added id; when that fails, Save again sends only the share", async () => {
    api.world.refuses.setJobTypePercent = bad("permission_denied", 403);
    const { page, sheet } = await openAdd();
    await sheet.type("name", "Safe opening");
    await sheet.pickShare(1);
    await sheet.save();
    const said = page.text();
    api.world.refuses.setJobTypePercent = undefined;

    await sheet.save();

    const added = api.world.types[A]?.at(-1);
    expect(added).toMatchObject({ name: "Safe opening", percent: 36 });
    expect(said).toMatch(/job type is saved[^|]*share didn.t save/i);
    expect(sentIds()).toEqual(["addJobType", "setJobTypePercent", "setJobTypePercent"]);
    expect(sharesSent()).toEqual([
      [added?.id, 36],
      [added?.id, 36],
    ]);
    expect(sheet.isOpen()).toBe(false);
  });

  it("Given a try with no answer, when Save is pressed again, then the same Idempotency-Key is sent; a sheet opened again has a new key", async () => {
    api.world.refuses.addJobType = NO_ANSWER;
    const { page, sheet } = await openAdd();
    await sheet.type("name", "Safe opening");
    await sheet.save();
    await sheet.save();
    for (const { onRequestClose } of page.parts("Modal")) (onRequestClose as () => void)();
    await settle();
    await page.press(ADD);
    const again = sheet.values();
    await sheet.type("name", "Safe opening");

    await sheet.save();

    const [first, second, third] = addKeys();
    expect(first).toEqual(expect.any(String));
    expect(second).toBe(first);
    expect(third).toEqual(expect.any(String));
    expect(third).not.toBe(first);
    expect(again).toEqual(["", "", ""]);
  });

  it("Given `idempotency_key_reused`, then the sheet says the first try was saved, the list is read again and Save is off", async () => {
    api.world.refuses.addJobType = bad("idempotency_key_reused", 409);
    const { page, sheet } = await openAdd();
    await sheet.type("name", "Safe opening");
    const before = listReads();

    await sheet.save();

    expect(page.text()).toMatch(/first try was saved/i);
    expect(listReads()).toBeGreaterThan(before);
    expect(sheet.isSaveOff()).toBe(true);
  });

  it("Given `job_types_full`, then the sheet says the business has the most job types it can have", async () => {
    api.world.refuses.addJobType = bad("job_types_full", 409);
    const { page, sheet } = await openAdd();
    await sheet.type("name", "Safe opening");

    await sheet.save();

    expect(page.text()).toMatch(/most job types it can have/i);
    expect(sheet.input("name")?.value).toBe("Safe opening");
  });
});

describe("Stop offering", () => {
  it.each(["Keep it", "Android back"])(
    "Given Stop offering this job type, then a dialog asks first and nothing is sent; Keep it or Android back closes only the dialog (%s)",
    async (way) => {
      const { page, sheet } = await askStop();
      const dialog = dialogOf(page);

      if (way === "Keep it") await page.press(way);
      else dialog?.onClose();
      await settle();

      expect(dialog).toMatchObject({
        title: `Stop offering ${AC_NAME}?`,
        main: { label: "Keep it" },
        second: { label: "Stop offering", danger: true },
      });
      expect(dialogOf(page)).toBeUndefined();
      expect(sheet.isOpen()).toBe(true);
      expect(api.writes).toEqual([]);
    },
  );

  it.each([
    ["custom fields", [{ key: "tank", label: "Tank", type: "text", required: false }]],
    ["none", []],
  ])(
    "Given the dialog, then it says new jobs can't use it, open and past jobs keep it, and it must be added again to offer it; with custom fields, also that they don't come back (%s)",
    async (_what, fields) => {
      const [ac] = api.world.types[A] ?? [];
      if (ac) Object.assign(ac, { fields });

      const { page } = await askStop();

      const words = page.text();
      expect(dialogOf(page)).toBeDefined();
      expect(words).toMatch(/new jobs can.t use it/i);
      expect(words).toMatch(/open jobs and past jobs keep it/i);
      expect(words).toMatch(/add it again/i);
      expect(/(don.t|won.t) come back/i.test(words)).toBe(fields.length > 0);
    },
  );

  it("Given Stop offering, when pressed twice, then one `archiveJobType` is sent, the dialog and the sheet close and the list is read again", async () => {
    const { page, sheet } = await askStop();
    const press = dialogOf(page)?.second.onPress;
    const before = listReads();

    press?.();
    press?.();
    await settle();

    expect(api.writes).toEqual([
      { id: "archiveJobType", input: { params: { jobTypeId: AC }, body: { businessId: A } } },
    ]);
    expect(dialogOf(page)).toBeUndefined();
    expect(sheet.isOpen()).toBe(false);
    expect(listReads()).toBeGreaterThan(before);
    expect(page.words()).not.toContain(AC_NAME);
  });

  // Spec: agent-os/specs/2026-12-28-1400-servlex-look (B939)
  it("Given the new look, then stopping is the main button and red, and Keep it is the safe one", async () => {
    look.isNew = true;
    const { page } = await askStop();
    const { main, second } = page.parts("Dialog").find(({ visible }) => visible) as {
      main: { label: string; danger: boolean };
      second: { label: string; danger?: boolean };
    };
    look.isNew = false;
    expect(main).toMatchObject({ danger: true });
    expect(main.label).toMatch(/^Stop/);
    expect(second.label).toBe("Keep it");
    expect(second.danger).toBeUndefined();
  });

  it("Given it fails, then the dialog stays and says so", async () => {
    api.world.refuses.archiveJobType = DOWN;
    const { page } = await askStop();

    await page.press("Stop offering");

    expect(dialogOf(page)?.failed).toMatch(/didn.t save/i);
    expect(sent("archiveJobType")).toHaveLength(1);
  });

  it("Given a 404, then the list is read again: a type that is gone closes the sheet", async () => {
    const { page, sheet } = await askStop();
    api.world.types[A]?.shift();
    const before = api.asked("listJobTypes").length;

    await page.press("Stop offering");

    expect(api.asked("listJobTypes").length).toBeGreaterThan(before);
    expect(dialogOf(page)).toBeUndefined();
    expect(sheet.isOpen()).toBe(false);
  });

  it("Given a 404, then the list is read again: one that is still there says it changed", async () => {
    const { page, sheet } = await askStop();
    api.world.refuses.archiveJobType = bad("not_found", 404);
    const before = api.asked("listJobTypes").length;

    await page.press("Stop offering");

    expect(api.asked("listJobTypes").length).toBeGreaterThan(before);
    expect(dialogOf(page)).toBeUndefined();
    expect(page.text()).toMatch(/was changed/i);
    expect(sheet.isSaveOff()).toBe(true);
  });
});

describe("Around it", () => {
  const edit = async () => {
    const { sheet } = await openRow();
    await sheet.type("name", "AC tune-up");
    await sheet.save();
  };
  const share = async () => {
    const { sheet } = await openRow();
    await sheet.pickShare(1);
    await sheet.save();
  };
  const add = async () => {
    const { sheet } = await openAdd();
    await sheet.type("name", "Safe opening");
    await sheet.save();
  };
  const stop = async () => {
    const { page } = await askStop();
    await page.press("Stop offering");
  };

  it.each([
    ["an edit", "editJobType", edit, false],
    ["an add", "addJobType", add, false],
    ["a share", "setJobTypePercent", share, false],
    ["a stop", "archiveJobType", stop, false],
    ["an edit with no answer", "editJobType", edit, true],
    ["an add with no answer", "addJobType", add, true],
    ["a share with no answer", "setJobTypePercent", share, true],
    ["a stop with no answer", "archiveJobType", stop, true],
  ])(
    "Given an edit, add, share or stop that worked or may have worked, then the job type list, New job's job types and Get started of that business are read again (%s)",
    async (_what, route, write, isLost) => {
      if (isLost) api.world.loses.add(route);
      for (const id of [A, B]) {
        client().setQueryData(["jobTypes", id], []);
        client().setQueryData(["getStarted", id], {});
      }
      const isStale = (key: string, id: string) => client().getQueryState([key, id])?.isInvalidated;
      const before = listReads();

      await write();

      expect(sentIds()).toEqual([route]);
      expect(listReads()).toBeGreaterThan(before);
      expect([isStale("jobTypes", A), isStale("getStarted", A)]).toEqual([true, true]);
      expect([isStale("jobTypes", B), isStale("getStarted", B)]).toEqual([false, false]);
    },
  );

  it.each([
    ["the page was closed", () => leave()],
    ["the person signed out", async () => signInAs(null)],
  ])(
    "Given the sheet was closed or the person signed out before a slow answer, then nothing of the business is written to the cache (%s)",
    async (_how, go) => {
      const wait = held();
      api.world.waits.editJobType = wait.route();
      const { sheet } = await openRow();
      await sheet.type("name", "AC tune-up");
      await sheet.save();
      await go();
      const before = cached();
      const asked = listReads();

      wait.answer(undefined);
      await settle();

      expect(sentIds()).toEqual(["editJobType"]);
      expect(cached()).toBe(before);
      expect(cached()).not.toContain("AC tune-up");
      expect(listReads()).toBe(asked);
    },
  );

  it.each([
    ["someone else signed in", "0193b6a0-7c00-7000-8000-0000000000ff"],
    ["no one is signed in", null],
  ])(
    "Given a new name and a new share, when %s before the edit answers, then the share is not sent",
    async (_who, next) => {
      const wait = held();
      api.world.waits.editJobType = wait.route();
      const { sheet } = await openRow();
      await sheet.type("name", "AC tune-up");
      await sheet.pickShare(1);
      await sheet.save();
      signInAs(next);

      wait.answer(undefined);
      await settle();

      expect(sentIds()).toEqual(["editJobType"]);
    },
  );

  it.each([
    ["permission_denied", 403],
    ["no_business", 403],
    ["not_found", 404],
  ])(
    "Given an open sheet, when the list is refused (%s), then the sheet closes and no name or price is held",
    async (code, status) => {
      const { page, sheet } = await openRow();
      client().setQueryData(["jobTypes", A], [{ name: AC_NAME, priceMinCents: 15_000 }]);
      api.world.refuses.listJobTypes = bad(code, status);
      api.world.refuses.listJobTypePercents = bad(code, status);

      await client().invalidateQueries();
      await settle();

      expect(sheet.isOpen()).toBe(false);
      expect(page.words()).not.toContain(AC_NAME);
      expect(page.words()).not.toContain(ADD);
      expect(cached()).not.toContain(AC_NAME);
      expect(cached()).not.toContain("Dani");
    },
  );

  it("Given `team.manage` but not `business.manage`, then the sheet has only the share and Save, there is no Add job type, and `addJobType`, `editJobType` and `archiveJobType` are never called", async () => {
    // Someone may manage another business: its rights don't count here.
    signIn({ [A]: ["team.manage"], [B]: OWNER });
    const { page, sheet } = await openRow();
    const parts = [page.has("Input"), page.words().includes(STOP), page.words().includes(ADD)];
    await sheet.pickShare(1);

    await sheet.save();

    expect(parts).toEqual([false, false, false]);
    expect(sentIds()).toEqual(["setJobTypePercent"]);
    expect(sharesSent()).toEqual([[AC, 36]]);
    expect(sheet.isOpen()).toBe(false);
  });

  it("Given two businesses, then every read and write names the one that is open", async () => {
    signIn({ [A]: OWNER, [B]: OWNER });
    const { page, sheet } = await openRow(AC_NAME, B);
    await sheet.type("name", "AC tune-up");
    await sheet.pickShare(1);
    await sheet.save();
    await page.press(ADD);
    await sheet.type("name", "Safe opening");
    await sheet.save();
    await page.press(WATER_NAME);
    await page.press(STOP);
    await page.press("Stop offering");

    const reads = ["listJobTypes", "listJobTypePercents", "listMembers", "getBusinessSplit"];
    const inputs = [...reads.flatMap((id) => api.asked(id)), ...api.writes.map((one) => one.input)];
    expect(sentIds()).toEqual(["editJobType", "setJobTypePercent", "addJobType", "archiveJobType"]);
    expect(
      inputs.map(
        ({ params, query, body }) => query?.businessId ?? body?.businessId ?? params?.businessId,
      ),
    ).toEqual(inputs.map(() => B));
  });

  // The keyboard is checked on the device or the web build: the stand-in screen has none.
  it("Given the sheet's new parts, then every field and button has a label for the screen reader", async () => {
    const { page } = await openRow();

    const inputs = page.parts("Input").map(({ label }) => label);
    const nameless = page
      .all()
      .filter(({ props }) => typeof props.onPress === "function")
      .filter(({ props, kids }) => {
        const name = props.accessibilityLabel ?? props["aria-label"];
        return !name && kids.length === 0;
      });
    expect(inputs).toHaveLength(3);
    expect(new Set(inputs).size).toBe(3);
    expect(inputs.every((label) => typeof label === "string" && label !== "")).toBe(true);
    expect(nameless).toEqual([]);
  });
});

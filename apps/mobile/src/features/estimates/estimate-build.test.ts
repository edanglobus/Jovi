// Spec: agent-os/specs/2026-12-24-0643-phone-estimates, "Build and save" (B485, B597). The real page over a fake
// API; what is assumed of it is in fake-estimates.ts.
import { estimateLimits } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leave, seen, settle, start } from "../../../test/screen.fake";
import {
  A,
  type Api,
  asks,
  errorOf,
  estimate,
  fakeApi,
  fillItem,
  goBack,
  hasFields,
  isOff,
  JOB,
  late,
  NOW,
  OWNER,
  openEstimate,
  refused,
  TECH,
  timesLeft,
  type,
  valuesOf,
} from "./fake-estimates";

vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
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
vi.mock("expo-crypto", async () => (await import("./fake-estimates")).crypto());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());

let api: Api;

beforeEach(async () => {
  await start(NOW);
  seen.businesses = { [A]: OWNER };
  api = fakeApi();
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const draft = async () => {
  api.world.estimates = [estimate()];
  return openEstimate();
};
const AMOUNTS = ["$90.00", "$434.00", "$35.81", "$469.81"];

describe("a new estimate", () => {
  it("Given an open job with no estimate, when the page opens, then it shows one open empty item, valid for 30, and no create call is sent", async () => {
    const page = await openEstimate();

    expect(page.words()).toContain("New estimate");
    expect(
      ["text", "quantity", "price", "note"].map((one) => valuesOf(page, one as "text")),
    ).toEqual([[""], [""], [""], [""]]);
    expect(valuesOf(page, "validDays")).toEqual(["30"]);
    // Nothing to add up before the first price.
    expect(page.words()).not.toContain("Subtotal");
    expect(api.writes()).toEqual([]);
  });

  it.each([
    ["the owner", OWNER],
    ["the tech", TECH],
  ])(
    'Given a business rate of 825 and no estimate, when %s opens the page, then Tax reads "8.25%%", Save draft is off and going back asks nothing',
    async (_, actions) => {
      seen.businesses = { [A]: actions };
      const page = await openEstimate();

      await goBack();

      expect(valuesOf(page, "tax")).toEqual(["8.25%"]);
      expect(isOff(page, "Save draft")).toBe(true);
      expect(isOff(page, "Leave without saving")).toBeUndefined();
      expect(timesLeft()).toBe(1);
      expect(api.sentTo("getBusinessTaxRate")).toEqual([{ params: { businessId: A } }]);
    },
  );

  // Spec: agent-os/specs/2026-12-26-0900-tax-on-top, "Phone" (B720)
  it.each([
    ["the owner", OWNER],
    ["the tech", TECH],
  ])(
    "Given a job with its own rate, when %s starts an estimate, then Tax starts with that one",
    async (_, actions) => {
      seen.businesses = { [A]: actions };
      api.world.jobRate = 500;

      const page = await openEstimate();

      expect(valuesOf(page, "tax")).toEqual(["5%"]);
    },
  );

  it("Given the rate is loading, then the form waits", async () => {
    const rate = late();
    api.routes.getBusinessTaxRate = rate.answer;
    const page = await openEstimate();
    const whileLoading = [hasFields(page), isOff(page, "Save draft")];

    rate.release({ ok: true, value: { taxBasisPoints: 700 } });
    await settle();

    expect(whileLoading).toEqual([false, undefined]);
    expect(valuesOf(page, "tax")).toEqual(["7%"]);
  });

  it("Given the rate can't be read, then the page says so and Try again reads it", async () => {
    api.routes.getBusinessTaxRate = () => refused(503, "database_busy");
    const page = await openEstimate();
    const failed = { words: page.words(), fields: hasFields(page) };
    api.routes.getBusinessTaxRate = api.real.getBusinessTaxRate as () => unknown;

    await page.press("Try again");

    expect(failed.words).toContain("Couldn't load the estimate");
    expect(failed.fields).toBe(false);
    expect(valuesOf(page, "tax")).toEqual(["8.25%"]);
  });

  it.each([
    [403, "permission_denied"],
    [404, "not_found"],
  ])("Given a %s on the rate, then Tax is empty and the form works", async (status, code) => {
    api.routes.getBusinessTaxRate = () => refused(status, code);
    const page = await openEstimate();
    const tax = valuesOf(page, "tax");

    await fillItem(page, "Rekey cylinder", "2", "45");
    await page.press("Save draft");

    expect(tax).toEqual([""]);
    expect(api.sentTo("createEstimate")[0]?.body).toMatchObject({ taxBasisPoints: 0 });
    expect(page.text()).toContain("E-1007");
  });

  it("Given an estimate exists, when the page opens, then its own rate shows and the business's isn't asked for", async () => {
    api.world.estimates = [estimate({ taxBasisPoints: 700 })];

    const page = await openEstimate();

    expect(valuesOf(page, "tax")).toEqual(["7%"]);
    expect(api.sentTo("getBusinessTaxRate")).toEqual([]);
  });

  it("Given a filled form, when Save draft is pressed, then `createEstimate` is sent once with the checked body, and the page shows the answer's number, Draft and totals", async () => {
    const page = await openEstimate();
    await fillItem(page, " Rekey cylinder ", "2", "45");
    // A blank item is not one: it is dropped on save.
    await page.press("Add item");

    await page.press("Save draft");

    expect(api.writes()).toEqual([
      {
        id: "createEstimate",
        input: {
          params: { jobId: JOB },
          body: {
            businessId: A,
            lines: [{ text: "Rekey cylinder", quantity: 2, unitCents: 4500 }],
            taxBasisPoints: 825,
            validDays: 30,
            note: "",
          },
          idempotencyKey: expect.any(String),
        },
      },
    ]);
    expect(page.text()).toContain("E-1007");
    expect(page.words()).toEqual(expect.arrayContaining(["Draft", "$90.00", "$7.43", "$97.43"]));
    expect(isOff(page, "Save draft")).toBe(true);
  });
});

describe("a saved draft", () => {
  it("Given a saved draft, when an item, tax, valid for or the note changes and Save draft is pressed, then `editEstimate` is sent with all the lines and the page shows the answer's totals", async () => {
    const page = await draft();
    const { id, updatedAt } = api.newest();
    await page.press("Rekey cylinder");
    await type(page, "price", "50");
    await type(page, "tax", "0");
    await type(page, "validDays", "14");
    await type(page, "note", "New note");

    await page.press("Save draft");

    expect(api.writes()).toEqual([
      {
        id: "editEstimate",
        input: {
          params: { estimateId: id },
          body: {
            businessId: A,
            lines: [
              { text: "Rekey cylinder", quantity: 2, unitCents: 5000 },
              { text: "Smart lock", quantity: 1, unitCents: 24_900 },
              { text: "Install labor", quantity: 1, unitCents: 9500 },
            ],
            taxBasisPoints: 0,
            validDays: 14,
            note: "New note",
            updatedAt,
          },
        },
      },
    ]);
    expect(page.words()).toContain("$444.00");
    expect(page.words()).not.toContain("$469.81");
  });

  it('Given a draft of $469.81, when a price is changed and not saved, then the item\'s total, subtotal, tax and total read "—" with "Save to see the new total"', async () => {
    const page = await draft();
    const before = page.words();

    await page.press("Rekey cylinder");
    await type(page, "price", "50");
    await page.press("Done");

    expect(before).toEqual(expect.arrayContaining(AMOUNTS));
    expect(before).not.toContain("—");
    // The first item, the subtotal, the tax and the total at least.
    expect(page.words().filter((word) => word === "—").length).toBeGreaterThanOrEqual(4);
    expect(page.words()).toContain("Save to see the new total");
    for (const amount of AMOUNTS) expect(page.words()).not.toContain(amount);
  });

  it("Given a draft of $469.81, when only the note is changed, then no amount changes", async () => {
    const page = await draft();

    await type(page, "note", "New note");

    expect(page.words()).toEqual(expect.arrayContaining(AMOUNTS));
    expect(page.text()).not.toMatch(/—|Save to see/);
    expect(isOff(page, "Save draft")).toBe(false);
  });

  it("Given a draft, when an item's row is pressed, then its text, quantity and price open in place and the one open before closes; Done closes it and the row shows what is typed", async () => {
    const page = await draft();
    await page.press("Rekey cylinder");
    const first = valuesOf(page, "text");

    await page.press("Smart lock");
    const second = (["text", "quantity", "price"] as const).map((name) => valuesOf(page, name));
    await fillItem(page, "Door closer", "3", "20");
    await page.press("Done");

    expect(first).toEqual(["Rekey cylinder"]);
    expect(second).toEqual([["Smart lock"], ["1"], ["$249.00"]]);
    expect(valuesOf(page, "text")).toEqual([]);
    expect(isOff(page, "Done")).toBeUndefined();
    expect(page.words()).toEqual(expect.arrayContaining(["Door closer", "3 × $20.00"]));
    expect(page.words()).toContain("2 × $45.00");
  });

  it("Given an item is added, then it opens; given one is removed, then its fields go and the draft is unsaved", async () => {
    const page = await draft();
    await page.press("Add item");
    const added = valuesOf(page, "text");
    await page.press("Smart lock");

    await page.press("Remove Smart lock");
    await page.press("Save draft");

    expect(added).toEqual([""]);
    expect(valuesOf(page, "text")).toEqual([]);
    expect(page.words()).not.toContain("Smart lock");
    expect(api.newest().lines.map(({ text }) => text)).toEqual(["Rekey cylinder", "Install labor"]);
  });

  it("Given 50 items, then Add item is off; with one removed it works", async () => {
    const lines = Array.from({ length: estimateLimits.maxLines }, (_, at) => ({
      text: `Part ${at + 1}.`,
      quantity: 1,
      unitCents: 100,
    }));
    api.world.estimates = [estimate({ lines })];
    const page = await openEstimate();
    const full = isOff(page, "Add item");

    await page.press("Part 50.");
    await page.press("Remove Part 50.");

    expect(full).toBe(true);
    expect(isOff(page, "Add item")).toBe(false);
  });

  it("Given a field with a problem, when Save draft is pressed, then nothing is sent, the first item with a problem opens and the field says what is wrong", async () => {
    const page = await draft();
    await page.press("Install labor");
    await type(page, "price", "abc");
    await page.press("Smart lock");
    await type(page, "quantity", "0");
    await page.press("Done");

    await page.press("Save draft");

    expect(api.writes()).toEqual([]);
    expect(valuesOf(page, "text")).toEqual(["Smart lock"]);
    expect(errorOf(page, "quantity")).toBe("1 to 999");
    expect(errorOf(page, "price")).toBeFalsy();
  });

  it.each([
    ["tax", "101", "Use 0 to 100, like 8.25"],
    ["validDays", "0", "Use 1 to 365 days"],
  ] as const)(
    "Given a problem in %s, when Save draft is pressed, then nothing is sent and the field says what is wrong",
    async (name, typed, problem) => {
      const page = await draft();
      await type(page, name, typed);

      await page.press("Save draft");

      expect(api.writes()).toEqual([]);
      expect(errorOf(page, name)).toBe(problem);
    },
  );

  it("Given 422 `total_too_large`, when a save fails, then a line says the total is too high and the typed text stays", async () => {
    api.routes.editEstimate = () => refused(422, "total_too_large");
    const page = await draft();
    await type(page, "note", "My words");

    await page.press("Save draft");

    expect(page.text()).toContain("The total is too high. Lower a price or a quantity.");
    expect(valuesOf(page, "note")).toEqual(["My words"]);
    expect(isOff(page, "Save draft")).toBe(false);
  });

  it("Given a save is running, when Save draft or Send is pressed again, then nothing more is sent", async () => {
    const save = late();
    const page = await draft();
    api.routes.editEstimate = save.answer;
    await type(page, "note", "My words");
    await page.press("Save draft");

    await page.press("Save draft");
    await page.press("Send by email");

    expect(api.writes()).toHaveLength(1);
    expect(asks(page)).toBe(false);
    save.release(api.real.editEstimate?.(api.sentTo("editEstimate")[0] ?? {}));
    await settle();
    expect(isOff(page, "Save draft")).toBe(true);
    expect(asks(page)).toBe(false);
  });

  it("Given text typed while a save runs, when the save answers, then the new text stays, still unsaved", async () => {
    const save = late();
    const page = await draft();
    api.routes.editEstimate = save.answer;
    await type(page, "tax", "0");
    await page.press("Save draft");

    await type(page, "note", "Typed later");
    save.release(api.real.editEstimate?.(api.sentTo("editEstimate")[0] ?? {}));
    await settle();

    expect(valuesOf(page, "note")).toEqual(["Typed later"]);
    expect(isOff(page, "Save draft")).toBe(false);
  });
});

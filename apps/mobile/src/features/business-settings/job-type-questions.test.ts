// Spec: agent-os/specs/2026-12-26-2000-job-type-questions (B751), "The owner's questions: phone and web".
// The real page runs on the stand-in screen over a fake API.
import type { FieldDefinition } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leave, type Page, seen, settle, signInAs, start } from "../../../test/screen.fake";
import {
  A,
  type JobTypesApi,
  jobTypesApi,
  OWNER,
  openPage,
  sheetOf,
  signIn,
} from "./fake-job-types";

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
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../team", () => ({
  teamKeys: (businessId: string) => [["team", businessId]],
  backToBusiness: () => undefined,
}));

const AC = "AC service call";
const BRAND: FieldDefinition = { key: "brand", label: "Brand", type: "text", required: true };
const UNIT: FieldDefinition = {
  key: "unit",
  label: "Unit",
  type: "select",
  required: false,
  options: ["Window", "Central"],
};

let api: JobTypesApi;
const ask = (...fields: FieldDefinition[]) =>
  Object.assign(api.world.types[A]?.[0] ?? {}, { fields });
const sent = (id: string) =>
  api.writes.filter((one) => one.id === id).map(({ input }) => input.body?.fields);

async function openSheet(name = AC) {
  const page = await openPage();
  await page.press(name);
  return { page, sheet: sheetOf(page) };
}
const lineOf = (page: Page, title: string) => page.row(title)?.line;
const question = (page: Page) => page.parts("Input").find((one) => one.label === "Question");
/** Calls what the one part of this kind with this label was given. */
async function use(page: Page, type: string, label: string, handler: string, value: unknown) {
  const props = page.parts(type).find((one) => one.label === label);
  if (!props) throw new Error(`no ${label}: ${page.text()}`);
  (props[handler] as (value: unknown) => void)(value);
  await settle();
}
const write = (page: Page, words: string) => use(page, "Input", "Question", "onChangeText", words);
const setRequired = (page: Page, isRequired: boolean) =>
  use(page, "Checkbox", "Required", "onCheckedChange", isRequired);
const pickAnswer = (page: Page, kind: string) => use(page, "ChoiceChips", "Answer", "onPick", kind);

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

describe("What to ask (B751)", () => {
  it("Given a job type, when its sheet opens, then each question shows its words, answer kind and Required", async () => {
    ask(BRAND, UNIT);

    const { page } = await openSheet();

    expect(page.words()).toContain("What to ask");
    expect(lineOf(page, "Brand")).toBe("Text · Required");
    expect(lineOf(page, "Unit")).toBe("Pick one: Window, Central · Optional");
    expect(question(page)).toBeUndefined();
  });

  it("Given Add question, words and Save, then `editJobType` gets the whole list, and the sheet closes", async () => {
    ask(BRAND);
    const { page, sheet } = await openSheet();

    await page.press("Add question");
    await write(page, "Is it leaking?");
    await pickAnswer(page, "boolean");
    await sheet.save();

    expect(sent("editJobType")).toEqual([
      [BRAND, { label: "Is it leaking?", type: "boolean", required: false }],
    ]);
    expect(sheet.isOpen()).toBe(false);
  });

  it("Given Required is turned off or a question is removed, when saved, then the list says so", async () => {
    ask(BRAND, UNIT);
    const { page, sheet } = await openSheet();

    await page.press("Brand");
    await setRequired(page, false);
    await page.press("Unit");
    await page.press("Remove question");
    await sheet.save();

    expect(sent("editJobType")).toEqual([[{ ...BRAND, required: false }]]);
  });

  it.each([
    ["", "Write the question."],
    ["brand", "Another question has the same words."],
  ])(
    "Given a question with no words or the same words twice, when Save is pressed, then its line says so and nothing is sent (%s)",
    async (words, line) => {
      ask(BRAND);
      const { page, sheet } = await openSheet();
      await page.press("Add question");
      await write(page, words);
      // Closed: the problem opens it again.
      await page.press(words || "New question");

      await sheet.save();

      expect(question(page)?.error).toBe(line);
      expect(api.writes).toEqual([]);

      await write(page, "Model");
      expect(question(page)?.value).toBe("Model");
      await sheet.save();
      expect(sent("editJobType")).toEqual([
        [BRAND, { label: "Model", type: "text", required: false }],
      ]);
    },
  );

  it("Given no question was touched, when a name is saved, then `fields` is not sent", async () => {
    ask(BRAND);
    const { sheet } = await openSheet();

    await sheet.type("name", "AC visit");
    await sheet.save();

    expect(api.writes.map(({ input }) => input.body)).toEqual([
      { businessId: A, name: "AC visit" },
    ]);
  });

  it("Given 10 questions, then Add question is off", async () => {
    ask(
      ...Array.from({ length: 10 }, (_, at) => ({ ...BRAND, key: `q${at}`, label: `Part ${at}` })),
    );

    const { page } = await openSheet();

    expect(page.button("Add question")?.disabled).toBe(true);
    expect(page.text()).toContain("That's the most a job type can ask.");
  });

  it("Given a new job type with questions, when it is saved, then `addJobType` gets them", async () => {
    const { page, sheet } = await openSheet("Add job type");

    await sheet.type("name", "Duct cleaning");
    await page.press("Add question");
    await write(page, "How many vents?");
    await pickAnswer(page, "number");
    await setRequired(page, true);
    await sheet.save();

    expect(sent("addJobType")).toEqual([
      [{ label: "How many vents?", type: "number", required: true }],
    ]);
  });

  it("Given a person who may only set the share, then What to ask is not shown", async () => {
    signIn({ [A]: ["team.manage"] });
    ask(BRAND);

    const { page } = await openSheet();

    expect(page.words()).not.toContain("What to ask");
  });
});

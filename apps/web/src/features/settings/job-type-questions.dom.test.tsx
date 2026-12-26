// Spec: agent-os/specs/2026-12-26-2000-job-type-questions (B751), "The owner's questions: phone and web".
// Assumed markup: test/settings-page.fake.tsx and test/job-types.fake.tsx.
import type { FieldDefinition } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nameField, openButton, panel, panelSays } from "../../../test/job-types.fake";
import {
  A,
  callsOf,
  lineUnder,
  named,
  open,
  press,
  setUp,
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
const BRAND: FieldDefinition = { key: "brand", label: "Brand", type: "text", required: true };
const FUEL: FieldDefinition = {
  key: "fuel",
  label: "Fuel",
  type: "select",
  required: false,
  options: ["Gas", "Electric"],
};

const ask = (...fields: FieldDefinition[]) => {
  Object.assign(world.jobTypes[A]?.[0] ?? {}, { fields });
};
const openRow = async () => {
  await open(pages, "/settings/job-types");
  await press(openButton(HEATER));
};
const openAdd = async () => {
  await open(pages, "/settings/job-types");
  await press(named(document.body, "Add job type"));
};
const rows = () => [...(panel()?.querySelectorAll<HTMLElement>("button[aria-expanded]") ?? [])];
const row = (label: string) => rows().find((one) => words(one).startsWith(label));
const addQuestion = () => named(panel(), "Add question");
const save = () => press(named(panel(), "Save"));
function question(): HTMLInputElement {
  const label = [...(panel()?.querySelectorAll("label") ?? [])].find(
    (one) => words(one) === "Question",
  );
  const found = label && document.getElementById(label.htmlFor);
  if (!(found instanceof HTMLInputElement)) throw new Error("no question is open");
  return found;
}
const pickAnswer = (kind: string) =>
  press(
    [...(panel()?.querySelectorAll<HTMLElement>('[role="radio"]') ?? [])].find(
      (one) => words(one) === kind,
    ),
  );
const pressRequired = () => press(panel()?.querySelector<HTMLElement>('[role="checkbox"]'));
const sent = (id: string) => callsOf(id).map((one) => one.body?.fields);

beforeEach(setUp);
afterEach(tearDown);

describe("What to ask (B751)", () => {
  it("Given a job type, when its panel opens, then each question shows its words, answer kind and Required", async () => {
    ask(BRAND, FUEL);

    await openRow();

    expect(panelSays()).toContain("What to ask");
    expect(rows().map(words)).toEqual([
      expect.stringMatching(/^Brand\s*Text · Required$/),
      expect.stringMatching(/^Fuel\s*Pick one: Gas, Electric · Optional$/),
    ]);
  });

  it("Given Add question, words and Save, then `editJobType` gets the whole list, and the panel closes", async () => {
    ask(BRAND);
    await openRow();

    await press(addQuestion());
    await type(question(), "Is it leaking?");
    await pickAnswer("Yes or no");
    await save();

    expect(sent("editJobType")).toEqual([
      [BRAND, { label: "Is it leaking?", type: "boolean", required: false }],
    ]);
    expect(panel()).toBeNull();
  });

  it("Given Required is turned off or a question is removed, when saved, then the list says so", async () => {
    ask(BRAND, FUEL);
    await openRow();

    await press(row("Brand"));
    await pressRequired();
    await press(row("Fuel"));
    await press(named(panel(), "Remove question"));
    await save();

    expect(sent("editJobType")).toEqual([[{ ...BRAND, required: false }]]);
  });

  it.each([
    ["", "Write the question."],
    ["brand", "Another question has the same words."],
  ])(
    "Given a question with no words or the same words twice, when Save is pressed, then its line says so and nothing is sent (%s)",
    async (label, line) => {
      ask(BRAND);
      await openRow();
      await press(addQuestion());
      if (label) await type(question(), label);
      // Closed: the problem opens it again.
      await press(row(label || "New question"));

      await save();

      expect(lineUnder(question())).toContain(line);
      expect(writes()).toEqual([]);

      await type(question(), "Model");
      expect(question().value).toBe("Model");
      await save();
      expect(sent("editJobType")).toEqual([
        [BRAND, { label: "Model", type: "text", required: false }],
      ]);
    },
  );

  it("Given no question was touched, when a name is saved, then `fields` is not sent", async () => {
    ask(BRAND);
    await openRow();

    await type(nameField(), "Heater");
    await save();

    expect(callsOf("editJobType").map((one) => one.body)).toEqual([
      { businessId: A, name: "Heater" },
    ]);
  });

  it("Given 10 questions, then Add question is off", async () => {
    ask(
      ...Array.from({ length: 10 }, (_, at) => ({ ...BRAND, key: `q${at}`, label: `Part ${at}` })),
    );

    await openRow();

    expect(addQuestion()?.hasAttribute("disabled")).toBe(true);
    expect(panelSays()).toContain("That's the most a job type can ask.");
  });

  it("Given a new job type with questions, when it is saved, then `addJobType` gets them", async () => {
    await openAdd();

    await type(nameField(), "Drain cleaning");
    await press(addQuestion());
    await type(question(), "How many drains?");
    await pickAnswer("Number");
    await pressRequired();
    await save();

    expect(sent("addJobType")).toEqual([
      [{ label: "How many drains?", type: "number", required: true }],
    ]);
  });
});

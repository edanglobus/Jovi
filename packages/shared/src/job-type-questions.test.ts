// Spec: agent-os/specs/2026-12-26-2000-job-type-questions (B751)
import { describe, expect, it } from "vitest";
import {
  canAddQuestion,
  type FieldDefinition,
  type JobType,
  linesOf,
  NOTHING_UNSURE,
  saveJobType,
  type TypedQuestion,
  typedOf,
  withNewQuestion,
  withoutQuestion,
  withQuestion,
} from "./index";

const MAKE: FieldDefinition = { key: "make", label: "Make", type: "text", required: true };
const LOCK: FieldDefinition = {
  key: "lock",
  label: "Lock",
  type: "select",
  required: false,
  options: ["Knob", "Deadbolt"],
};
const SAVED: JobType = {
  id: "0193b6a0-7c00-7000-8000-0000000000c1",
  key: "car",
  name: "Car",
  icon: "car",
  durationMinutes: 30,
  priceMinCents: null,
  priceMaxCents: null,
  fields: [MAKE, LOCK],
};
const typed = typedOf({ jobType: SAVED, percent: null });
const questions = typed.questions ?? [];

/** Saves these questions and answers the one body the API got, or undefined. */
async function sent(next: readonly TypedQuestion[], jobType: JobType | null = SAVED, name = "Car") {
  const bodies: { fields?: unknown }[] = [];
  const call = async (_route: unknown, input: { body: { fields?: unknown } }) => {
    bodies.push(input.body);
    return { ok: true, value: { jobType: SAVED } };
  };
  const { end } = await saveJobType({
    api: { call } as unknown as Parameters<typeof saveJobType>[0]["api"],
    businessId: "0193b6a0-7c00-7000-8000-00000000000a",
    addKey: "key-1",
    saved: { jobType, percent: null },
    unsure: NOTHING_UNSURE,
    typed: { ...typed, name, questions: next },
    readAgain: async () => null,
  });
  expect(end).toEqual({ kind: "done" });
  return bodies[0];
}

describe("the questions of a job type (B751)", () => {
  it("Given a new question, a changed one and a removed one, when it is saved, then the whole list is sent, saved ones with their key", async () => {
    const added = withQuestion(withNewQuestion(questions, "new"), "new", {
      label: "  Push\tstart ",
      type: "boolean",
    });

    const body = await sent(withQuestion(added, "make", { required: false }));
    const without = await sent(withoutQuestion(questions, "make"));

    expect(body?.fields).toEqual([
      { ...MAKE, required: false },
      LOCK,
      { label: "Push start", type: "boolean", required: false },
    ]);
    expect(without?.fields).toEqual([LOCK]);
  });

  it("Given no question was touched, when a name is saved, then `fields` is not sent", async () => {
    expect(await sent(questions, SAVED, "Cars")).not.toHaveProperty("fields");
    expect(await sent(questions)).toBeUndefined();
  });

  it("Given a new job type, when it is saved, then `addJobType` gets its questions, and no list when it has none", async () => {
    const one = withQuestion(withNewQuestion([], "new"), "new", { label: "Make" });

    expect((await sent(one, null))?.fields).toEqual([
      { label: "Make", type: "text", required: false },
    ]);
    expect(await sent([], null)).not.toHaveProperty("fields");
  });

  it("Given a question with no words, too many, or the words of another, then its line says so", () => {
    const wrong = [
      ["", "questionMissing"],
      ["x".repeat(61), "questionTooLong"],
      [" lock ", "questionTwice"],
    ];

    for (const [label, code] of wrong) {
      const next = withQuestion(withNewQuestion(questions, "new"), "new", { label: label ?? "" });
      expect(linesOf({ ...typed, questions: next })).toEqual({ questions: { new: code } });
    }
    expect(linesOf(typed)).toEqual({});
  });

  it("Given 10 questions, then no more can be added", () => {
    let many: TypedQuestion[] = [];
    for (let at = 0; at < 11; at++) many = withNewQuestion(many, String(at));

    expect(many).toHaveLength(10);
    expect(canAddQuestion(many)).toBe(false);
  });
});

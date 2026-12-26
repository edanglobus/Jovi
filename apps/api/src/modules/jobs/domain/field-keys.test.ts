// Spec: agent-os/specs/2026-12-26-2000-job-type-questions (B751)
import type { FieldInput } from "@jovi/shared";
import { fieldDefinitionSchema } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { withFieldKeys } from "./field-keys";

const ask = (label: string, key?: string): FieldInput => ({
  ...(key && { key }),
  label,
  type: "text",
  required: false,
});
const keysOf = (...fields: FieldInput[]) => withFieldKeys(fields).map(({ key }) => key);

describe("the key of a question", () => {
  it("Given saved and new questions, then the order stays, a saved one keeps its key and a new one gets a key from its words", () => {
    expect(withFieldKeys([ask("How many doors?"), ask("Car make", "vehicle_make")])).toEqual([
      { key: "how_many_doors", label: "How many doors?", type: "text", required: false },
      { key: "vehicle_make", label: "Car make", type: "text", required: false },
    ]);
  });

  it("Given two new questions whose words make the same key, or one a saved question has, then the next gets `_2`", () => {
    expect(keysOf(ask("Door?"), ask("Door!"), ask("Door."))).toEqual(["door", "door_2", "door_3"]);
    expect(keysOf(ask("Make"), ask("Car make", "make"))).toEqual(["make_2", "make"]);
  });

  it.each(["דגם הרכב", "2 doors?", "constructor", "x".repeat(59), "?"])(
    "Given words that make no key of their own (%s), then the key is still one a job can hold",
    (label) => {
      for (const field of withFieldKeys([ask(label), ask(`${label}!`)])) {
        expect(fieldDefinitionSchema.safeParse(field).success).toBe(true);
        expect(field.key.length).toBeLessThanOrEqual(60);
        expect(Object.keys(Object.prototype)).not.toContain(field.key);
        expect(field.key).not.toBe("constructor");
      }
    },
  );
});

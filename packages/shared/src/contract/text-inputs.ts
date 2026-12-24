// The text rules of the routes' inputs, in one place so two routes with the same field can't differ.
// Answers keep their own schemas: a text saved with a tab before these rules must still be read.
// Specs: agent-os/specs/2026-12-23-1432-job-text-and-address-rules (B524),
// agent-os/specs/2026-12-23-2045-job-text-and-lock-guard (B552),
// agent-os/specs/2026-12-24-0430-clean-text-left (B571)
import { z } from "zod";
import { anyControl, controlExceptLines, halfCharacter } from "../control-characters";

const NO_CONTROL = "No control characters";
const NO_HALF = "No broken characters";

/** A text of one line. Trim it first: a tab at the ends is dropped, not refused. */
export const cleanLine = (text: z.ZodString) =>
  text
    .refine((value) => !anyControl.test(value), NO_CONTROL)
    .refine((value) => !halfCharacter.test(value), NO_HALF);

/** A longer text: tabs and line breaks stay, every line break is saved as one kind. */
export const linesInput = (max: number) =>
  z
    .string()
    .trim()
    .overwrite((value) => value.replace(/\r\n?/g, "\n"))
    .max(max)
    .refine((value) => !controlExceptLines.test(value), NO_CONTROL)
    .refine((value) => !halfCharacter.test(value), NO_HALF);

/** The search box text (`q`). */
export const searchInput = cleanLine(z.string().trim().min(2).max(100));

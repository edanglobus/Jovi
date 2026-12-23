import { z } from "zod";

// Hosted Storage says "already exists" as HTTP 400 with the 409 in the body. It uses 409 for
// other things too, so the body must also say Duplicate.
const duplicate = z.object({
  statusCode: z.union([z.literal("409"), z.literal(409)]),
  error: z.literal("Duplicate"),
});

const parsed = (body: string): unknown => {
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
};

/** Does this Storage answer say the file is already there (B500)? `body` is the raw text; never log it. */
export function isAlreadyStored(status: number, body: string): boolean {
  if (status === 409) return true;
  return status === 400 && duplicate.safeParse(parsed(body)).success;
}

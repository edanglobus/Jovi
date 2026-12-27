// Spec: agent-os/specs/2026-12-27-1425-note-for-next-time (B866)
import { describe, expect, it } from "vitest";
import {
  canRemoveNote,
  closeJob,
  doneCloseBody,
  donePreviewBody,
  type NextTimeNote,
  noteBy,
} from "./index";

const note = (parts: Partial<NextTimeNote> = {}): NextTimeNote => ({
  id: "0193b6a0-7c00-7000-8000-0000000000d1",
  text: "Side gate sticks, lift it.",
  at: "2026-12-14T03:00:00.000Z",
  byName: "Mike Davis",
  isMine: false,
  ...parts,
});
const close = (nextTimeNote?: string) => ({
  businessId: "0193b6a0-7c00-7000-8000-0000000000b1",
  amountCents: 18_500,
  parts: [],
  paymentMethod: "cash" as const,
  paidTo: "tech" as const,
  ...(nextTimeNote !== undefined && { nextTimeNote }),
});

describe("a note for next time", () => {
  it("Given a typed note, then the close sends it clean and the split is never asked with it", () => {
    const body = doneCloseBody(close("  Side gate sticks.\nMax barks.  "), false);

    expect(body).toMatchObject({ nextTimeNote: "Side gate sticks.\nMax barks." });
    expect(closeJob.body.safeParse(body).success).toBe(true);
    expect(donePreviewBody(close("Side gate sticks."))).not.toHaveProperty("nextTimeNote");
  });

  it("Given no note or a blank one, then the close has no note, as before", () => {
    for (const typed of [undefined, "", "  \n "]) {
      expect(doneCloseBody(close(typed), false)).not.toHaveProperty("nextTimeNote");
    }
  });

  it.each<[string, boolean, string[], boolean]>([
    ["who wrote it", true, ["job.close"], true],
    ["another tech", false, ["job.close"], false],
    ["an owner", false, ["job.close", "job.view_all", "customer.view"], true],
    ["who sees all jobs but no customers", false, ["job.close", "job.view_all"], false],
    ["who can't close jobs", true, [], false],
  ])("Given %s, then Remove shows only when the API would do it", (_, isMine, actions, can) => {
    expect(canRemoveNote(note({ isMine }), actions)).toBe(can);
  });

  it("Given who wrote it, then it is me, someone by name, or nobody once erased, with the business's day", () => {
    const zone = { locale: "en-US", timeZone: "America/New_York" };
    const date = "December 13, 2026";

    expect(noteBy(note({ isMine: true }), zone)).toEqual({ by: "me", name: "Mike Davis", date });
    expect(noteBy(note(), zone)).toEqual({ by: "someone", name: "Mike Davis", date });
    expect(noteBy(note({ byName: null }), zone)).toEqual({ by: null, name: "", date });
  });
});

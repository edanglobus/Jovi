// Spec: agent-os/specs/2026-12-27-1425-note-for-next-time (B866): leaving a note with the close, and the
// last visit's note on the next job. The whole page with its hooks in happy-dom; the API is a fake.
import type { NextTimeNote } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CLOSER,
  closeAnswers,
  closeButton,
  field,
  fill,
  omar,
  openJob,
  panel,
  pick,
  startClose,
} from "../../../test/close-job.fake";
import {
  A,
  api,
  auth,
  failed,
  named,
  ok,
  open,
  press,
  sections,
  sentTo,
  settle,
  setUp,
  tearDown,
  wait,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const FIELD = "Good to know next time (optional)";
const NOTE: NextTimeNote = {
  id: "0193b6a0-7c00-7000-8000-0000000000d1",
  text: "Side gate sticks, lift it.",
  at: "2026-12-14T18:00:00.000Z",
  byName: "Mike Davis",
  isMine: false,
};

beforeEach(async () => {
  setUp();
  auth.businesses = { [A]: [...CLOSER, "customer.view"] };
  closeAnswers();
  await open(<p />);
});
afterEach(tearDown);

describe("closing with a note", () => {
  it("Given a note typed in the close form, when it is sent, then the close has it, and the split was not asked again for it", async () => {
    await openJob(<JobsPage />, omar());
    await startClose();
    await pick("Cash");
    await wait(400);
    const asked = sentTo("previewJobClose").length;

    expect(field(FIELD)?.maxLength).toBe(300);
    expect(panel()).toContain("next sees this. The customer doesn't.");
    await fill(FIELD, " Side gate sticks. ");
    await wait(400);
    await press(closeButton());

    expect(sentTo("closeJob")[0]?.input.body).toMatchObject({ nextTimeNote: "Side gate sticks." });
    expect(sentTo("previewJobClose")).toHaveLength(asked);
  });
});

describe("the note from the last visit", () => {
  const withNote = (parts: Partial<NextTimeNote> = {}) =>
    openJob(<JobsPage />, omar(), { nextTimeNote: { ...NOTE, ...parts } });

  it("Given another's note, then the panel has Good to know, the words, who and when", async () => {
    await withNote();

    expect(sections()).toContain("Good to know");
    expect(panel()).toContain("“Side gate sticks, lift it.”");
    expect(panel()).toContain("Mike Davis wrote this on December 14, 2026");
  });

  it("Given my own note, then it says You know this one; given none, then neither shows", async () => {
    await withNote({ isMine: true });
    expect(sections()).toContain("You know this one");
    expect(panel()).toContain("You wrote this on December 14, 2026");

    await openJob(<JobsPage />, omar(), { nextTimeNote: null });
    expect(sections()).not.toContain("You know this one");
  });

  const ask = () =>
    [...document.querySelectorAll<HTMLElement>('[role="alertdialog"]')].find((one) =>
      words(one).includes("Remove this note?"),
    );
  const yes = async () => {
    await press(named(document, "Remove this note"));
    await press(
      [...(ask()?.querySelectorAll("button") ?? [])].find((one) => words(one) === "Remove"),
    );
    await settle();
  };

  it("Given Remove and yes, then the API removes it and the note goes", async () => {
    api.answers.removeNextTimeNote = () => ok(undefined);
    await withNote();

    await yes();

    expect(sentTo("removeNextTimeNote").map(({ input }) => [input.params, input.query])).toEqual([
      [{ noteId: NOTE.id }, { businessId: A }],
    ]);
    expect(sections()).not.toContain("Good to know");
    expect(ask()).toBeUndefined();
  });

  it("Given it is on its way, when Keep it is pressed, then the question stays until the answer", async () => {
    api.answers.removeNextTimeNote = () => new Promise(() => undefined);
    await withNote();
    await yes();

    await press(
      [...(ask()?.querySelectorAll("button") ?? [])].find((one) => words(one) === "Keep it"),
    );

    expect(ask()).toBeDefined();
  });

  it("Given removing fails, then the note stays and the question says so", async () => {
    api.answers.removeNextTimeNote = () => failed("service_unavailable");
    await withNote();

    await yes();

    expect(sections()).toContain("Good to know");
    expect(words(ask())).toContain("The note is still there.");
  });
});

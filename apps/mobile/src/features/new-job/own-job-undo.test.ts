// Spec: agent-os/specs/2026-12-24-0600-phone-tech-adds-job (B436): the bar after a tech added a job. The job
// is added through the real sheet (./fake-add-job.ts), and Undo is what the bar's button does:
// `sentToast.undo`, as for "Job sent". The owner's bar: ./sent-toast.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Screen } from "../../testing/fake-screen";
import {
  addButton,
  B,
  BRIGHT,
  closeSheet as closeAddJob,
  DANI,
  fake,
  fillJob,
  MIKE,
  NOW,
  offline as noAnswer,
  openSheet as openAddJob,
  PHONE,
  refused,
  resetPhone,
} from "./fake-add-job";
import { sentToast } from "./sent-toast";

vi.mock("react", async () => (await import("../../testing/fake-screen")).react);
vi.mock(
  "@tanstack/react-query",
  async () => (await import("../../testing/fake-screen")).reactQuery,
);
vi.mock("@jovi/ui", async () => (await import("../../testing/fake-screen")).ui);
vi.mock("react-native", async () => (await import("../../testing/fake-screen")).reactNative);
vi.mock(
  "react-native-safe-area-context",
  async () => (await import("../../testing/fake-screen")).safeArea,
);
vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("../auth", async () => (await import("./fake-add-job")).auth);
vi.mock("../shell", async () => (await import("./fake-add-job")).shell);
vi.mock("../my-schedule", async () => (await import("./fake-add-job")).mySchedule);
vi.mock("expo-router", async () => (await import("./fake-add-job")).expoRouter);
vi.mock("expo-crypto", async () => (await import("./fake-add-job")).expoCrypto);
vi.mock("./components/TimePicker", async () => (await import("./fake-add-job")).timePicker);

/** Moves the fake clock by nothing, so answers on their way land. */
const tick = () => vi.advanceTimersByTimeAsync(0);
const openSheet = () => openAddJob(tick);
/** Closes the sheet, then lets the draft be saved. */
const closeSheet = async (screen: Screen) => {
  await closeAddJob(screen);
  await vi.advanceTimersByTimeAsync(600);
};

describe("a job a tech added: Undo", () => {
  const rereads: string[] = [];
  /** What `JobSentToast` passes: the phone's API and the reads that list a job. */
  const pressUndo = () =>
    sentToast.undo({
      call: (async (route: { id: string }, input: unknown) => {
        const { api } = await import("../auth");
        return api.call(route as never, input as never);
      }) as never,
      rereads: [
        async (businessId) => {
          rereads.push(businessId);
        },
      ],
    });
  async function added() {
    const screen = await openSheet();
    await fillJob(screen);
    await screen.press(addButton());
    await closeSheet(screen);
  }
  const jobId = () => fake.bodies("addOwnJob")[0]?.id;

  beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
    resetPhone();
    rereads.length = 0;
  });
  afterEach(() => {
    vi.advanceTimersByTime(60_000);
    vi.useRealTimers();
  });

  it("Given a job was added, then Undo shows for 10 seconds, then the bar goes", async () => {
    const screen = await openSheet();
    await fillJob(screen);
    await screen.press(addButton());
    const shown = sentToast.read();

    await vi.advanceTimersByTimeAsync(9_900);
    const late = sentToast.read();
    await vi.advanceTimersByTimeAsync(100);

    expect(shown).toEqual({ text: `Added for ${BRIGHT}`, undo: "ready" });
    expect(late).toEqual(shown);
    expect(sentToast.read()).toBeNull();
  });

  it("Given Undo is pressed twice, then `undoOwnJob` is sent once, with the job and its business", async () => {
    await added();

    await Promise.all([pressUndo(), pressUndo()]);

    expect(fake.calls("undoOwnJob").map((one) => one.input)).toEqual([
      { params: { jobId: jobId() }, body: { businessId: B } },
    ]);
    expect(fake.calls("pullBackJob")).toEqual([]);
  });

  it("Given Undo worked, then the bar says the job was removed, the schedule and Jobs are read again, and the phone's saved copy of the job is gone", async () => {
    await added();

    await pressUndo();
    const shown = sentToast.read();
    await vi.advanceTimersByTimeAsync(4_000);

    expect(shown).toEqual({
      text: "Job removed. What you typed is still in Add a job.",
      undo: null,
    });
    expect(rereads).toEqual([B]);
    expect(fake.leftSavedReads).toEqual([[DANI, B, jobId()]]);
    expect(sentToast.read()).toBeNull();
  });

  it("Given Undo worked, when Add a job opens, then what was typed is there with a new id and no business picked (one business: named)", async () => {
    await added();
    await pressUndo();

    const screen = await openSheet();
    const typed = [screen.value("Phone"), screen.value("Name"), screen.value("Address")];
    const unpicked = screen.isOff("Pick a business first");
    await closeSheet(screen);
    fake.only(B);
    const one = await openSheet();
    const named = one.words().includes(addButton());
    await one.press("Lockout");
    await one.type("Door", "Front");
    await one.press(addButton());

    expect(typed).toEqual([PHONE, "Sarah Miller", "12 Oak St"]);
    expect(unpicked).toBe(true);
    expect(named).toBe(true);
    expect(fake.bodies("addOwnJob")).toHaveLength(2);
    expect(fake.bodies("addOwnJob")[1]?.id).not.toBe(jobId());
  });

  it("Given a new draft was started before Undo worked, then it stays", async () => {
    await added();
    const next = await openSheet();
    await next.type("Phone", "512-201-9999");
    await closeSheet(next);

    await pressUndo();
    await vi.advanceTimersByTimeAsync(600);
    const said = sentToast.read()?.text;
    const screen = await openSheet();

    expect(fake.calls("undoOwnJob")).toHaveLength(1);
    // What was typed for the first job is not in Add a job now, so the bar doesn't say so.
    expect(said).toBe("Job removed.");
    expect(screen.value("Phone")).toBe("512-201-9999");
    expect(screen.value("Name")).toBe("");
  });

  it("Given 409 `undo_too_late`, then it says to ask the business to cancel, there is no Undo any more and nothing is read again", async () => {
    await added();
    fake.queue("undoOwnJob", refused(409, "undo_too_late"));

    await pressUndo();

    expect(sentToast.read()).toEqual({
      text: `Too late to undo. Ask ${BRIGHT} to cancel it.`,
      undo: null,
    });
    expect(rereads).toEqual([]);
    expect(fake.leftSavedReads).toEqual([]);
  });

  it("Given Undo had no answer, then it says so and Undo can be pressed again", async () => {
    await added();
    await vi.advanceTimersByTimeAsync(8_000);
    fake.queue("undoOwnJob", noAnswer);

    await pressUndo();
    const shown = sentToast.read();
    await vi.advanceTimersByTimeAsync(9_000);
    await pressUndo();

    expect(shown).toEqual({ text: "No connection. Try again.", undo: "ready" });
    expect(fake.calls("undoOwnJob")).toHaveLength(2);
    expect(rereads).toEqual([B]);
  });

  it.each([
    ["signs out", () => fake.signOut()],
    ["is followed by someone else", () => fake.signInAs(MIKE)],
  ])(
    "Given the bar shows, when the tech %s, then it goes and Undo sends nothing",
    async (_name, leave) => {
      await added();

      await leave();
      const shown = sentToast.read();
      await pressUndo();

      expect(shown).toBeNull();
      expect(fake.calls("undoOwnJob")).toEqual([]);
    },
  );

  it("Given Undo is on its way, when the tech signs out, then the bar stays gone and nothing typed is kept", async () => {
    await added();
    let answer = (_result: ReturnType<typeof refused>): void => undefined;
    fake.queue(
      "undoOwnJob",
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const undone = pressUndo();
    await tick();

    await fake.signOut();
    answer({ ok: true, value: {} });
    await undone;

    expect(sentToast.read()).toBeNull();
    expect(fake.draft()).toBeNull();
    expect(fake.leftSavedReads).toEqual([]);
  });
});

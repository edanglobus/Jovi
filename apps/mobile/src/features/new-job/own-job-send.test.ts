// Spec: agent-os/specs/2026-12-24-0600-phone-tech-adds-job (B436): saving, no answer, then something
// changed. The assumed doors are listed in ./fake-add-job.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { t } from "../../i18n";
import type { Screen } from "../../testing/fake-screen";
import {
  addButton,
  B,
  BRIGHT,
  C,
  COAST,
  closeSheet as closeAddJob,
  DANI,
  fake,
  fillJob,
  MIKE,
  NOW,
  offline,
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

const OPEN_JOB = "You already have an open job for this phone";
const NO_CONNECTION = t("newJob.offline");
const ids = () => fake.bodies("addOwnJob").map((body) => body.id);
const routes = () =>
  fake.sent.map((one) => one.route).filter((route) => /^(add|undo)OwnJob$/.test(route));

/** The bar the sheet uses: another one after `vi.resetModules()`. */
const toastNow = async () => (await import("./sent-toast")).sentToast.read();

async function filled() {
  const screen = await openSheet();
  await fillJob(screen);
  return screen;
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  resetPhone();
});
afterEach(async () => {
  await vi.advanceTimersByTimeAsync(60_000);
  vi.useRealTimers();
});

describe("saving", () => {
  it('Given the save works, then the draft is gone, the sheet closes once and the bar says "Added for Bright Home Services" with Undo', async () => {
    const screen = await filled();
    await vi.advanceTimersByTimeAsync(600);

    await screen.press(addButton());
    await closeSheet(screen);

    expect(fake.draft()).toBeNull();
    expect(fake.closes).toHaveLength(1);
    expect(sentToast.read()).toEqual({ text: `Added for ${BRIGHT}`, undo: "ready" });
  });

  it("Given the button is pressed twice at once, then one job is sent and the sheet closes once", async () => {
    const screen = await filled();

    screen.tap(addButton());
    screen.tap(addButton());
    await screen.settle();

    expect(fake.calls("addOwnJob")).toHaveLength(1);
    expect(fake.closes).toHaveLength(1);
  });

  it('Given no answer, then "No connection" shows, the draft stays, and pressing again sends the same id', async () => {
    fake.queue("addOwnJob", offline);
    const screen = await filled();

    await screen.press(addButton());
    const words = screen.words();
    await vi.advanceTimersByTimeAsync(600);
    const kept = fake.draft();
    await screen.press(addButton());

    expect(words).toContain(NO_CONNECTION);
    expect(kept).toMatchObject({ phone: PHONE });
    expect(ids()).toHaveLength(2);
    expect(ids()[1]).toBe(ids()[0]);
  });

  it("Given no answer, when the app is closed and opened again, then the draft is there and still sends the same id", async () => {
    fake.queue("addOwnJob", offline);
    const first = await filled();
    await first.press(addButton());
    await closeSheet(first);
    vi.resetModules();

    const second = await openSheet();
    const typed = second.value(t("newJob.phone"));
    await second.press(addButton());

    expect(typed).toBe(PHONE);
    expect(ids()).toHaveLength(2);
    expect(ids()[1]).toBe(ids()[0]);
    expect(fake.calls("undoOwnJob")).toEqual([]);
  });

  it("Given this tech holds an open job for that phone, then they are warned and may continue (parent)", async () => {
    fake.queue("addOwnJob", refused(409, "open_job_exists"));
    const screen = await filled();

    await screen.press(addButton());
    const warned = screen.text();
    await screen.press("Add it anyway");

    expect(warned).toContain(OPEN_JOB);
    expect(fake.bodies("addOwnJob")[1]).toMatchObject({ allowOpenJob: true, id: ids()[0] });
    expect(fake.closes).toHaveLength(1);
  });

  it.each([
    [
      "phone",
      async (screen: Awaited<ReturnType<typeof filled>>) => {
        await screen.type(t("newJob.phone"), "512-201-4411");
      },
    ],
    [
      "business",
      async (screen: Awaited<ReturnType<typeof filled>>) => {
        await screen.press("Change");
        await screen.press(COAST);
        await screen.press("Rekey");
      },
    ],
  ])(
    "Given the open job warning, when the phone or the business changes, then it goes and `allowOpenJob` is not sent (%s)",
    async (what, change) => {
      fake.queue("addOwnJob", refused(409, "open_job_exists"));
      const screen = await filled();
      await screen.press(addButton());
      const warned = screen.text();

      await change(screen);
      const after = screen.text();
      await screen.press(addButton(what === "business" ? COAST : BRIGHT));

      expect(warned).toContain(OPEN_JOB);
      expect(after).not.toContain(OPEN_JOB);
      expect(fake.bodies("addOwnJob")).toHaveLength(2);
      expect(fake.bodies("addOwnJob")[1]?.allowOpenJob ?? false).toBe(false);
    },
  );

  it("Given 400 with a field in More, then More opens and the field has the API's words", async () => {
    fake.queue("addOwnJob", {
      ok: false,
      status: 400,
      error: {
        code: "validation_failed",
        message: "Check the fields",
        details: [{ path: "quotedPriceCents", message: "Price is too high" }],
      },
    });
    const screen = await filled();

    await screen.press(addButton());

    const price = screen.nodes().find((node) => node.props.label === t("newJob.price"));
    expect(price?.props.error).toBe("Price is too high");
  });

  it("Given 409 `job_id_taken`, then it says the job was saved before, the draft is gone, and no second job is sent", async () => {
    fake.queue("addOwnJob", refused(409, "job_id_taken"));
    const screen = await filled();
    await vi.advanceTimersByTimeAsync(600);

    await screen.press(addButton());
    const words = screen.text();
    await screen.press("Done");
    await closeSheet(screen);

    expect(words).toContain(`This job was saved before and is not yours any more. Ask ${BRIGHT}.`);
    expect(fake.draft()).toBeNull();
    expect(fake.calls("addOwnJob")).toHaveLength(1);
    expect(fake.closes).toHaveLength(1);
  });

  it('Given the job was saved or said to be saved before, then "Draft saved" does not show: the draft is gone', async () => {
    const saved = await filled();
    const before = saved.words();
    await saved.press(addButton());
    const afterSave = saved.words();
    await closeSheet(saved);
    fake.queue("addOwnJob", refused(409, "job_id_taken"));
    const taken = await filled();
    await taken.press(addButton());

    expect(before).toContain(t("newJob.draftSaved"));
    expect(afterSave).not.toContain(t("newJob.draftSaved"));
    expect(taken.words()).toContain("Done");
    expect(taken.words()).not.toContain(t("newJob.draftSaved"));
  });

  it("Given any other failure, then the draft stays and the words of the error show", async () => {
    fake.queue("addOwnJob", refused(500, "something_new", "The kettle is on fire"));
    const screen = await filled();

    await screen.press(addButton());
    await vi.advanceTimersByTimeAsync(600);

    expect(screen.words()).toContain("The kettle is on fire");
    expect(fake.draft()).toMatchObject({ phone: PHONE });
    expect(fake.closes).toEqual([]);
  });
});

describe("no answer, then something changed", () => {
  /** A job for B was sent and got no answer. */
  async function unanswered() {
    fake.queue("addOwnJob", offline);
    const screen = await filled();
    await screen.press(addButton());
    return screen;
  }
  const changeName = (screen: Awaited<ReturnType<typeof filled>>) =>
    screen.type("Name", "Sara Miller");

  it("Given no answer for B, when a field changes and the button is pressed, then the first job is undone before the new one is sent with a new id", async () => {
    const screen = await unanswered();

    await changeName(screen);
    await screen.press(addButton());

    expect(routes()).toEqual(["addOwnJob", "undoOwnJob", "addOwnJob"]);
    expect(fake.calls("undoOwnJob")[0]?.input).toEqual({
      params: { jobId: ids()[0] },
      body: { businessId: B },
    });
    expect(ids()[1]).not.toBe(ids()[0]);
  });

  it("Given no answer for B, when C is picked and the button is pressed, then the undo goes to B and the job to C", async () => {
    const screen = await unanswered();

    await screen.press("Change");
    await screen.press(COAST);
    await screen.press("Rekey");
    await screen.press(addButton(COAST));

    expect(routes()).toEqual(["addOwnJob", "undoOwnJob", "addOwnJob"]);
    expect(fake.bodies("undoOwnJob")).toEqual([{ businessId: B }]);
    expect(fake.bodies("addOwnJob")[1]).toMatchObject({ businessId: C });
    expect(ids()[1]).not.toBe(ids()[0]);
  });

  it.each([
    [403, "permission_denied"],
    [404, "not_found"],
  ])("Given that undo answers 403 or 404, then the new job is sent (%i)", async (status, code) => {
    const screen = await unanswered();
    fake.queue("undoOwnJob", refused(status, code));

    await changeName(screen);
    await screen.press(addButton());

    expect(routes()).toEqual(["addOwnJob", "undoOwnJob", "addOwnJob"]);
    expect(fake.closes).toHaveLength(1);
  });

  it("Given that undo answers 409 `undo_too_late`, then nothing more is sent, it says the job was already saved for B, and the draft is gone", async () => {
    const screen = await unanswered();
    fake.queue("undoOwnJob", refused(409, "undo_too_late"));

    await changeName(screen);
    await screen.press(addButton());
    const words = screen.text();
    await screen.press("Done");
    await closeSheet(screen);

    expect(words).toContain(
      `This job was already saved for ${BRIGHT}, as you first typed it. Open it on Today to check it.`,
    );
    expect(routes()).toEqual(["addOwnJob", "undoOwnJob"]);
    expect(fake.draft()).toBeNull();
  });

  it("Given that undo has no answer, then nothing more is sent and the draft stays", async () => {
    const screen = await unanswered();
    fake.queue("undoOwnJob", offline);

    await changeName(screen);
    await screen.press(addButton());
    await vi.advanceTimersByTimeAsync(600);

    expect(routes()).toEqual(["addOwnJob", "undoOwnJob"]);
    expect(screen.words()).toContain(NO_CONNECTION);
    expect(fake.draft(DANI)).toMatchObject({ customerName: "Sara Miller" });
  });

  it.each([
    ["a 400", refused(400, "validation_failed")],
    ["`open_job_exists`", refused(409, "open_job_exists")],
  ])(
    "Given a 400 or `open_job_exists`, when a field changes, then no undo is sent: nothing was saved (%s)",
    async (_name, answered) => {
      fake.queue("addOwnJob", answered);
      const screen = await filled();
      await screen.press(addButton());

      await changeName(screen);
      // The warning may still show for a changed name: the button is then "Add it anyway".
      const button = screen.words().includes(addButton()) ? addButton() : "Add it anyway";
      await screen.press(button);

      expect(routes()).toEqual(["addOwnJob", "addOwnJob"]);
    },
  );

  const serverError = refused(500, "internal", "Something went wrong");
  const pickCoast = async (screen: Screen) => {
    await screen.press(screen.words().includes("Change") ? "Change" : COAST);
    if (screen.words().includes(BRIGHT)) await screen.press(COAST);
    await screen.press("Rekey");
  };

  it("Given a 500, when a field changes, then the first job is undone before the new one is sent with a new id", async () => {
    fake.queue("addOwnJob", serverError);
    const screen = await filled();
    await screen.press(addButton());

    await changeName(screen);
    await screen.press(addButton());

    expect(routes()).toEqual(["addOwnJob", "undoOwnJob", "addOwnJob"]);
    expect(fake.calls("undoOwnJob")[0]?.input.params).toEqual({ jobId: ids()[0] });
    expect(ids()[1]).not.toBe(ids()[0]);
    expect(fake.bodies("addOwnJob")[1]).toMatchObject({ customerName: "Sara Miller" });
  });

  it("Given a 500 for B, when nothing changes, then the same id is sent again with no undo", async () => {
    fake.queue("addOwnJob", serverError);
    const screen = await filled();

    await screen.press(addButton());
    await screen.press(addButton());

    expect(routes()).toEqual(["addOwnJob", "addOwnJob"]);
    expect(ids()[1]).toBe(ids()[0]);
  });

  it("Given a 500 for B, when C is picked, then the undo goes to B and the job to C with a new id", async () => {
    fake.queue("addOwnJob", serverError);
    const screen = await filled();
    await screen.press(addButton());

    await pickCoast(screen);
    await screen.press(addButton(COAST));

    expect(routes()).toEqual(["addOwnJob", "undoOwnJob", "addOwnJob"]);
    expect(fake.bodies("undoOwnJob")).toEqual([{ businessId: B }]);
    expect(fake.bodies("addOwnJob")[1]).toMatchObject({ businessId: C });
    expect(ids()[1]).not.toBe(ids()[0]);
  });

  it("Given no answer for B, then a 403, when C is picked, then the undo goes to B and the job to C with a new id", async () => {
    fake.queue("addOwnJob", offline, refused(403, "permission_denied"));
    const screen = await filled();
    await screen.press(addButton());
    await screen.press(addButton());

    await pickCoast(screen);
    await screen.press(addButton(COAST));

    expect(routes()).toEqual(["addOwnJob", "addOwnJob", "undoOwnJob", "addOwnJob"]);
    expect(fake.calls("undoOwnJob")[0]?.input).toEqual({
      params: { jobId: ids()[0] },
      body: { businessId: B },
    });
    expect(fake.bodies("addOwnJob")[2]).toMatchObject({ businessId: C });
    expect(ids()[2]).not.toBe(ids()[0]);
  });

  it.each([
    ["429", refused(429, "rate_limited")],
    // The job type may have changed since: the API checks the fields before it looks for the id.
    ["400", refused(400, "validation_failed")],
  ])(
    "Given no answer, then a %s, when a field changes, then the first job is still undone first",
    async (_name, answered) => {
      fake.queue("addOwnJob", offline, answered);
      const screen = await filled();
      await screen.press(addButton());
      await screen.press(addButton());

      await changeName(screen);
      await screen.press(addButton());

      expect(routes()).toEqual(["addOwnJob", "addOwnJob", "undoOwnJob", "addOwnJob"]);
      expect(ids()[2]).not.toBe(ids()[0]);
    },
  );

  /** Changed after no answer, and the first job's undo is on its way until the test answers it. */
  async function undoing() {
    let answer = (_result: ReturnType<typeof refused>): void => undefined;
    const screen = await unanswered();
    await changeName(screen);
    fake.queue(
      "undoOwnJob",
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    await screen.press(addButton());
    return { screen, answer: () => answer({ ok: true, value: {} }) };
  }

  it("Given the undo is on its way, when a field or the business is changed, then nothing changes: what was pressed is sent", async () => {
    const { screen, answer } = await undoing();

    await screen.type("Name", "Someone Else");
    await screen.press("Change");
    await screen.press(COAST);
    const shown = screen.value("Name");
    answer();
    await screen.settle();

    expect(shown).toBe("Sara Miller");
    expect(routes()).toEqual(["addOwnJob", "undoOwnJob", "addOwnJob"]);
    expect(fake.bodies("addOwnJob")[1]).toMatchObject({
      businessId: B,
      customerName: "Sara Miller",
    });
    expect((await toastNow())?.text).toBe(`Added for ${BRIGHT}`);
  });

  it("Given a send that failed, then the fields can be changed again", async () => {
    const screen = await unanswered();

    await screen.type("Name", "Someone Else");

    expect(screen.value("Name")).toBe("Someone Else");
  });

  it.each([
    ["signs out", () => fake.signOut()],
    ["is followed by someone else", () => fake.signInAs(MIKE)],
  ])(
    "Given the undo is on its way, when the tech %s, then the new job is not sent",
    async (_name, leave) => {
      const { screen, answer } = await undoing();

      await leave();
      answer();
      await screen.settle();

      expect(routes()).toEqual(["addOwnJob", "undoOwnJob"]);
      expect(await toastNow()).toBeNull();
    },
  );
});

// Spec: agent-os/specs/2026-12-26-1600-phone-offer-pages-v4 (B642), "Hand back" and the line of "Today's
// notices" it leaves. The real page and its hook run on the stand-in screen over a fake API. Which reason
// goes out, and the key: hand-back.test.ts.
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
  held,
  leave,
  open,
  type Page,
  seen,
  settle,
  start,
} from "../../../test/screen.fake";
import { A, jobId, TECH } from "../../../test/today.fake";
import { t } from "../../i18n";
import { HandBackToast } from "./components/HandBackToast";
import { HandBackScreen } from "./screens/HandBackScreen";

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
const look = vi.hoisted(() => ({ isNew: false }));
vi.mock("../appearance", () => ({ useIsNewLook: () => look.isNew }));
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../my-schedule", () => ({
  dropEarlierRow: async () => undefined,
  leaveSavedReads: async () => undefined,
}));

const REASONS = ["Can't make it in time", "Vehicle or tool problem", "Something else"];
const [LATE = "", VEHICLE = "", OTHER = ""] = REASONS;
const NOTE = "Add a note (optional)";
const GIVE = "Give this job back";
const KEEP = "Keep the job";
const DONE = "Job given back. The office can send it again.";

async function openHandBack(answer: () => unknown = () => good(undefined)) {
  const api = fakeRoutes({ handBackJob: () => answer() });
  const page = await open(() => jsx(HandBackScreen, { businessId: A, jobId: jobId("c1") }));
  const sent = () =>
    api.asked("handBackJob") as { body: { reason: string }; idempotencyKey: string }[];
  return { page, api, sent };
}
const picked = (page: Page) => REASONS.map((reason) => page.row(reason)?.picked);
/** The answer is in the footer: nothing of the form is between it and the button. */
const isOverButtons = (page: Page, answer: string, button: string) => {
  const words = page.words();
  const between = words.slice(words.indexOf(answer), words.indexOf(button));
  return between.length > 0 && ![NOTE, ...REASONS].some((word) => between.includes(word));
};

beforeEach(async () => {
  await start("2026-12-22T15:41:00.000Z");
  seen.businesses = { [A]: TECH };
  look.isNew = false;
});
afterEach(async () => {
  // The line of a job given back leaves by itself.
  await settle(4_000);
  await leave();
  vi.useRealTimers();
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B939)
describe("Hand back in the new look", () => {
  it("Given a reason is picked, then the blue button sends it, and the X keeps the job", async () => {
    look.isNew = true;
    const { page, sent } = await openHandBack();
    expect(page.words()).toContain("Why are you giving this job back?");
    expect(page.button(GIVE)?.variant).toBe("primary");

    await page.press(VEHICLE);
    await page.press(GIVE);
    expect(sent()[0]?.body.reason).toBe(VEHICLE);
  });

  it("Given the X is pressed, then the job is kept and nothing is sent", async () => {
    look.isNew = true;
    const { page, sent } = await openHandBack();
    const [x] = page.parts("IconButton") as unknown as [{ label: string; onPress: () => void }];
    expect(x.label).toBe(KEEP);
    x.onPress();
    await settle();
    expect(seen.router.back).toHaveBeenCalledOnce();
    expect(sent()).toEqual([]);
  });
});

describe("Hand back", () => {
  it("Given Give job back, then the question, who sees the reason, three reasons as radio rows with none picked, the note and both buttons show, all from v4 parts", async () => {
    const { page } = await openHandBack();

    expect(page.words()).toEqual(
      expect.arrayContaining([
        "Give job back",
        "Why are you giving this job back?",
        "The office sees your reason. The job will need a tech again.",
        NOTE,
        GIVE,
        KEEP,
      ]),
    );
    expect(page.rows().map(({ title }) => title)).toEqual(REASONS);
    expect(picked(page)).toEqual([false, false, false]);
    expect(page.oldKit()).toEqual([]);
    expect(page.has("SheetPage")).toBe(true);
  });

  it('Given the three reasons, then they are one radio group named "Reason"', async () => {
    const { page } = await openHandBack();

    const group = page.all().find(({ props }) => props.role === "radiogroup");
    const inside = group?.kids.filter((kid) => typeof kid !== "string" && kid.type === "ListRow");

    expect(group?.props["aria-label"]).toBe("Reason");
    expect(inside).toHaveLength(3);
  });

  it("Given a reason is pressed, then only that row is picked and read as checked", async () => {
    const { page } = await openHandBack();

    await page.press(VEHICLE);
    const first = picked(page);
    await page.press(LATE);

    // A ListRow with `picked` is a radio that says if it is checked (packages/ui).
    expect(first).toEqual([false, true, false]);
    expect(picked(page)).toEqual([true, false, false]);
  });

  it('Given no reason, when Give this job back is pressed, then "No reason selected" shows over the buttons, nothing is sent and the button is off until a reason is picked', async () => {
    const { page, sent } = await openHandBack();
    const before = page.button(GIVE)?.disabled;

    await page.press(GIVE);
    const isOver = isOverButtons(page, "No reason selected", GIVE);
    const red = page.red();
    const off = page.button(GIVE)?.disabled;
    await page.press(LATE);

    expect(before).toBeFalsy();
    expect(isOver).toBe(true);
    expect(red).toEqual([]);
    expect(off).toBe(true);
    expect(sent()).toEqual([]);
    expect(page.button(GIVE)?.disabled).toBeFalsy();
    expect(page.words()).not.toContain("No reason selected");
  });

  it('Given "Something else" with no note, when it is sent, then "Add a note to say why" shows under the note and nothing is sent', async () => {
    const { page, sent } = await openHandBack();
    await page.press(OTHER);

    await page.press(GIVE);
    const { error } = page.field(NOTE) ?? {};
    await page.type(NOTE, "My van broke down");
    await page.press(GIVE);

    expect(error).toBe("Add a note to say why");
    expect(sent().map(({ body }) => body.reason)).toEqual(["My van broke down"]);
  });

  it("Given it is on its way, then the button shows the spinner, the note can't be changed and Keep the job is off", async () => {
    const call = held();
    const { page, sent } = await openHandBack(call.route);
    await page.press(LATE);

    await page.press(GIVE);
    const { loading } = page.button(GIVE) ?? {};
    const note = page.field(NOTE);
    const keep = page.button(KEEP);
    await page.press(KEEP);

    expect(loading).toBe(true);
    expect(note?.disabled).toBe(true);
    expect(keep?.disabled).toBe(true);
    expect(seen.router.back).not.toHaveBeenCalled();
    expect(sent()).toHaveLength(1);
  });

  it.each([
    [
      "it failed, then its words show in red with Try again",
      bad("internal_error", 500),
      "That didn't go through",
      "Try again",
      true,
    ],
    [
      "no connection, then not in red, with Check connection",
      bad("service_unavailable"),
      "You're offline",
      "Check connection",
      false,
    ],
  ])("Given %s; it sends again with the same key", async (_what, answer, words, again, isRed) => {
    const { page, sent } = await openHandBack(() => answer);
    await page.press(LATE);

    await page.press(GIVE);
    const isOver = isOverButtons(page, words, again);
    const red = page.red();
    await page.press(again);

    const keys = sent().map(({ idempotencyKey }) => idempotencyKey);
    expect(isOver).toBe(true);
    expect(red).toEqual(isRed ? [words] : []);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toEqual(expect.any(String));
    expect(keys[1]).toBe(keys[0]);
  });

  it.each([
    [
      "no reason is picked",
      null,
      () => good(undefined),
      "No reason selected",
      "techJob.handBack.empty.body",
    ],
    [
      "it is on its way",
      LATE,
      held().route,
      "Giving the job back…",
      "techJob.handBack.loading.body",
    ],
    [
      "it failed",
      LATE,
      () => bad("internal_error", 500),
      "That didn't go through",
      "techJob.handBack.error.body",
    ],
    [
      "there is no connection",
      LATE,
      () => bad("service_unavailable"),
      "You're offline",
      "techJob.handBack.offline.body",
    ],
  ] as const)(
    "Given %s, then both sentences of the answer are in one alert",
    async (_what, reason, answer, title, body) => {
      const { page } = await openHandBack(answer);
      if (reason) await page.press(reason);

      await page.press(GIVE);
      const alert = page.all().find(({ props }) => props.role === "alert");

      expect(page.alerts()).toBe(1);
      expect(alert?.kids).toEqual([
        expect.objectContaining({ type: "ReadNote", kids: [title, t(body)] }),
      ]);
    },
  );

  it("Given Keep the job, when pressed, then the page closes and nothing is sent", async () => {
    const { page, sent } = await openHandBack();
    await page.press(LATE);

    await page.press(KEEP);

    expect(seen.router.back).toHaveBeenCalledTimes(1);
    expect(sent()).toEqual([]);
  });
});

describe("Today's notices", () => {
  // Over the tab bar of every tab: shell/phone-shell.test.ts.
  it("Given a job was given back, then the same line shows over the tab bar as before", async () => {
    const { page } = await openHandBack();
    const toast = await open(HandBackToast);
    const before = toast.words();
    await page.press(LATE);

    await page.press(GIVE);
    const shown = { words: toast.words(), alerts: toast.alerts() };
    await settle(4_000);

    expect(seen.router.dismissTo).toHaveBeenCalledWith("/today");
    expect(before).toEqual([]);
    expect(shown).toEqual({ words: [DONE], alerts: 1 });
    expect(toast.words()).toEqual([]);
  });
});

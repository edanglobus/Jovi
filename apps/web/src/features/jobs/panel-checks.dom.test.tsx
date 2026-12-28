// Spec: agent-os/specs/2026-12-24-0140-web-panel-checks (B549, B490): the checks and the photo over the
// job's panel are the shared Dialog, and the panel's last old buttons. The whole page with its hooks in
// happy-dom; the API and the signed in person are fakes (test/jobs-page.fake.tsx).
// Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addPart,
  CLOSER,
  closeAnswers,
  closeButton,
  fill,
  omar,
  openJob,
  pick,
  startClose,
} from "../../../test/close-job.fake";
import {
  A,
  api,
  assignTo,
  auth,
  checkOf,
  DANI,
  detailsOf,
  dialog,
  dimmed,
  doneJob,
  escapeIn,
  failed,
  freeTechs,
  inDialog,
  isSharedCheck,
  kevin,
  moneyPreview,
  named,
  ok,
  open,
  press,
  pressAt,
  pressBeside,
  section,
  sentTo,
  setUp,
  setWindowWidth,
  sharePreview,
  tearDown,
  wait,
  words,
} from "../../../test/jobs-page.fake";
import { saveNewTime } from "../../../test/late-edit.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const CANCEL = "Cancel this job?";
const BUSY = "is busy then";
const PARTS = "Parts cost more than the job";
const PHOTO = {
  attachmentId: "0193b6a0-7c00-7000-8000-0000000000f1",
  url: "https://storage.example.invalid/sign/a.jpg",
  expiresAt: "2026-12-22T21:00:00.000Z",
  takenAt: "2026-12-22T16:00:00.000Z",
  takenBy: "Mike Tan",
};

const title = () => words(dialog()?.querySelector("h2"));
const inCheck = (check: string, name: string) =>
  named(checkOf(check) ?? document.createElement("p"), name);
/** The check's own buttons, first to last, without its reasons. */
const buttonsOf = (check: string) =>
  [...(checkOf(check)?.querySelectorAll("button") ?? [])].filter(
    (one) => one.getAttribute("role") !== "radio",
  );
/** The shared `Button`'s look: the blue main one, or the red one. */
const kindOf = (button: Element) => {
  if (button.classList.contains("bg-action-primary")) return "main";
  return button.classList.contains("bg-action-destructive") ? "destructive" : "other";
};
const lookOf = (check: string) => ({
  role: checkOf(check)?.getAttribute("role"),
  shared: isSharedCheck(checkOf(check)),
  buttons: buttonsOf(check).map((one) => [words(one), kindOf(one)]),
});
const reasons = () =>
  [
    ...(checkOf(CANCEL)?.querySelectorAll<HTMLElement>(
      '[role="radio"], input[type="radio"]:not([aria-hidden])',
    ) ?? []),
  ].map((one) => ({ one, name: words(one.closest("label") ?? one) }));
const otherField = () =>
  checkOf(CANCEL)?.querySelector<HTMLInputElement>('input[placeholder="Type a short reason"]');
/** Presses a button as a person does: it has the focus first. */
async function pressFocused(button: HTMLElement | undefined) {
  act(() => button?.focus());
  await press(button);
}
const inPanel = () => dialog()?.contains(document.activeElement) === true;

/** Opens Omar's arrived job, then Cancel this job? over it. */
async function openCancel() {
  const row = await openJob(<JobsPage />, omar());
  await pressFocused(inDialog("Cancel job"));
  return row;
}
/** Opens Kevin's job with no tech, then the busy check over it. */
async function openBusy() {
  api.answers.assignJob = () => failed("tech_busy");
  const row = await openJob(<JobsPage />, kevin());
  await pressFocused(assignTo("Dani"));
  return row;
}
async function openBusyEdit() {
  api.answers.editJob = () => ({
    ok: false,
    status: 409,
    error: { code: "tech_busy", message: "Refused", details: [] },
  });
  await openJob(<JobsPage />, omar());
  await saveNewTime();
}
async function askInCorrection() {
  api.answers.correctJobAmount = () => failed("parts_above_amount_not_confirmed");
  await openJob(<JobsPage />, doneJob());
  await press(inDialog("Correct the amount"));
  await fill("New price", "5");
  const reason = [...(dialog()?.querySelectorAll("label") ?? [])].find((one) =>
    words(one).startsWith("Reason"),
  );
  await fill(words(reason), "Wrong price");
  await wait(400);
  await press(inDialog("Save correction"));
}
async function askInClose() {
  await openJob(<JobsPage />, omar());
  await startClose();
  await pick("Cash");
  await addPart("Safe", "200.00", 1, "tech");
  await wait(400);
  await press(closeButton());
}

beforeEach(async () => {
  setUp();
  auth.businesses = { [A]: CLOSER };
  closeAnswers();
  api.answers.getFreeTechs = freeTechs;
  api.answers.previewJobPercent = sharePreview;
  api.answers.previewJobCorrection = () => ok({ preview: moneyPreview() });
  await open(<p />);
});
afterEach(tearDown);

describe("checks over a panel", () => {
  it('Given an open job, when Cancel job is pressed, then "Cancel this job?" is the shared dialog over the panel, with the reasons, Keep job and Cancel job', async () => {
    await openCancel();

    expect(lookOf(CANCEL)).toEqual({
      role: "alertdialog",
      shared: true,
      buttons: [
        ["Keep job", expect.any(String)],
        ["Cancel job", "destructive"],
      ],
    });
    expect(words(checkOf(CANCEL))).toContain("No money moves. The customer gets no message.");
    expect(reasons().map(({ name }) => name)).toEqual([
      "Customer canceled",
      "Customer found someone else",
      "Made by mistake",
      expect.stringMatching(/^Other/),
    ]);
    expect(title()).toBe("Omar Haddad");
  });

  it("Given Cancel this job? with Other and a typed reason, when the dimmed page is pressed, then it stays open with what was typed", async () => {
    await openCancel();
    await press(reasons().at(-1)?.one);
    const field = otherField();
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    act(() => {
      setValue?.call(field, "Moved away");
      field?.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const shared = isSharedCheck(checkOf(CANCEL));

    await pressBeside(checkOf(CANCEL));

    expect(shared).toBe(true);
    expect(otherField()?.value).toBe("Moved away");
    expect(sentTo("cancelJob")).toEqual([]);
  });

  it.each([
    ["Escape", () => escapeIn(checkOf(CANCEL))],
    ["Keep job", () => press(inCheck(CANCEL, "Keep job"))],
  ])(
    "Given Cancel this job?, when %s is pressed, then only the check closes, nothing is sent and the focus is back on Cancel job",
    async (_way, leave) => {
      await openCancel();
      const shared = isSharedCheck(checkOf(CANCEL));

      await leave();

      expect(shared).toBe(true);
      expect(checkOf(CANCEL)).toBeUndefined();
      expect(title()).toBe("Omar Haddad");
      expect(sentTo("cancelJob")).toEqual([]);
      expect(document.activeElement).toBe(inDialog("Cancel job"));
    },
  );

  it("Given a cancel gets no answer, then the reason shows in the check with Try again, which sends the same call", async () => {
    api.answers.cancelJob = () => failed("service_unavailable");
    await openCancel();
    await press(reasons()[1]?.one);

    await press(inCheck(CANCEL, "Cancel job"));
    const said = { shared: isSharedCheck(checkOf(CANCEL)), words: words(checkOf(CANCEL)) };
    await press(inCheck(CANCEL, "Try again"));

    const [first, second, ...more] = sentTo("cancelJob").map(({ input }) => input);
    expect(said.shared).toBe(true);
    expect(said.words).toContain("We can't tell if it was canceled.");
    expect(first?.body).toEqual({ businessId: A, reason: "Customer found someone else" });
    expect(second).toEqual(first);
    expect(more).toEqual([]);
  });

  const asks = [
    ["a correction", askInCorrection, "Save anyway", "New price", "5", "correctJobAmount", 1],
    ["a close", askInClose, "Close anyway", "Price", "130.00", "closeJob", 0],
  ] as const;
  it.each(
    asks.flatMap(([where, ask, anyway, field, value, route, sent]) =>
      (["Escape", "Cancel"] as const).map(
        (way) => [where, way, { ask, anyway, field, value, route, sent }] as const,
      ),
    ),
  )(
    'Given parts above the amount in %s, then "Parts cost more than the job" is the shared dialog; %s keeps the form and what was typed',
    async (_where, way, { ask, anyway, field, value, route, sent }) => {
      await ask();
      const look = lookOf(PARTS);
      const form = title();

      await (way === "Escape" ? escapeIn(checkOf(PARTS)) : press(inCheck(PARTS, "Cancel")));

      const label = [...(dialog()?.querySelectorAll("label") ?? [])].find((one) =>
        words(one).startsWith(field),
      );
      // The label is around its input (Correct the amount), or beside it (Close the job).
      const input =
        label?.querySelector("input") ??
        document.querySelector<HTMLInputElement>(`[id="${label?.htmlFor}"]`);
      expect(look).toEqual({
        role: "alertdialog",
        shared: true,
        buttons: [
          ["Cancel", "other"],
          [anyway, "main"],
        ],
      });
      expect(checkOf(PARTS)).toBeUndefined();
      expect(title()).toBe(form);
      expect(input?.value).toBe(value);
      expect(sentTo(route)).toHaveLength(sent);
    },
  );

  it.each([
    ["the job", openBusy, "Assign anyway", "Pick another tech"],
    ["Edit job", openBusyEdit, "Save anyway", "Change time"],
  ])(
    "Given a busy tech in %s, then the check is the shared dialog, and its main button is the safe one",
    async (_where, ask, anyway, safe) => {
      await ask();

      expect(lookOf(BUSY)).toEqual({
        role: "alertdialog",
        shared: true,
        buttons: [
          [anyway, "other"],
          [safe, "main"],
        ],
      });
    },
  );

  it.each([
    [CANCEL, openCancel, "Keep job", "Omar Haddad"],
    [BUSY, openBusy, "Pick another tech", "Kevin Brooks"],
  ])(
    "Given a check over a job on a page under 1200 px (%s), when the check or the dimmed page is pressed, then the job's panel stays open",
    async (check, ask, leave, name) => {
      setWindowWidth(1000);
      await ask();
      const shared = isSharedCheck(checkOf(check));

      await pressAt(checkOf(check)?.querySelector("h2"));
      const inside = { panel: title(), check: checkOf(check) !== undefined };
      await pressBeside(checkOf(check));
      const beside = { panel: title(), check: checkOf(check) !== undefined };
      await press(inCheck(check, leave));
      const after = title();
      // With no check, the same press closes the panel: the presses above were real ones.
      await pressAt(dimmed());

      expect(shared).toBe(true);
      expect([inside, beside]).toEqual(Array(2).fill({ panel: name, check: true }));
      expect(after).toBe(name);
      expect(dialog()).toBeNull();
    },
  );

  it("Given a check whose opener is gone, when it closes, then the focus is in the panel, never on the page's body", async () => {
    const row = await openCancel();
    const shared = isSharedCheck(checkOf(CANCEL));
    api.answers.cancelJob = () => {
      api.answers.getJobDetail = detailsOf([{ ...row, status: "canceled" }]);
      return ok({ job: {}, techNotified: false });
    };

    await press(inCheck(CANCEL, "Cancel job"));

    expect(shared).toBe(true);
    expect(checkOf(CANCEL)).toBeUndefined();
    expect(inDialog("Cancel job")).toBeUndefined();
    expect(inPanel()).toBe(true);
  });

  it("Given a check whose opener is off, when it closes, then the focus is in the panel, never on the page's body", async () => {
    await openBusy();
    const shared = isSharedCheck(checkOf(BUSY));
    api.answers.assignJob = () => new Promise(() => undefined);
    await press(inCheck(BUSY, "Assign anyway"));
    const isOff = assignTo("Dani")?.disabled;

    if (checkOf(BUSY)) await escapeIn(checkOf(BUSY));

    expect(shared).toBe(true);
    expect(isOff).toBe(true);
    expect(checkOf(BUSY)).toBeUndefined();
    expect(inPanel()).toBe(true);
  });
});

describe("the photo", () => {
  const photoButton = () =>
    section("Photo of the finished work")?.querySelector<HTMLElement>("button") ?? undefined;
  async function openPhoto() {
    api.answers.getJobClosePhoto = () => ok({ photo: PHOTO });
    const row = await openJob(<JobsPage />, doneJob());
    await pressFocused(photoButton());
    return `${row.jobType.name} · #${row.number}`;
  }

  it("Given a done job's photo, when it is pressed, then it opens in the shared dialog with the job's title, the photo, its caption and Close", async () => {
    const name = await openPhoto();

    const photo = checkOf(name);

    expect(photo?.getAttribute("role")).toBe("dialog");
    expect(isSharedCheck(photo)).toBe(true);
    expect(photo?.querySelector("img")?.getAttribute("src")).toBe(PHOTO.url);
    expect(words(photo)).toContain("Close photo · Mike Tan · Dec 22, 10:00 AM · Esc to close");
    expect(inCheck(name, "Close")).toBeDefined();
  });

  it.each(
    [1440, 1000].flatMap((width) =>
      (["Escape", "Close", "the dimmed page"] as const).map((way) => [way, width] as const),
    ),
  )(
    "Given the photo is open, when %s is pressed, then only the photo closes and the focus is back on the photo in the panel (%i px)",
    async (way, width) => {
      setWindowWidth(width);
      const name = await openPhoto();
      const shared = isSharedCheck(checkOf(name));

      if (way === "Escape") await escapeIn(checkOf(name));
      else if (way === "Close") await press(inCheck(name, "Close"));
      else await pressBeside(checkOf(name));

      expect(shared).toBe(true);
      expect(checkOf(name)).toBeUndefined();
      expect(title()).toBe("James Carter");
      expect(photoButton()).toBeDefined();
      expect(document.activeElement).toBe(photoButton());
    },
  );
});

describe("the job panel's last old buttons", () => {
  /** A v4 part is drawn with classes; the old ones have their look inline. */
  const isV4 = (button: HTMLElement | undefined) =>
    button !== undefined && !button.hasAttribute("style") && button.className !== "";

  it("Given the free techs can't be read in Resend to, then Try again is a v4 button and reads them again", async () => {
    await openJob(<JobsPage />, kevin({ status: "offered" }), {
      openOffers: [{ techId: DANI, techName: "Dani", sentAt: "2026-12-22T20:00:00.000Z" }],
    });
    api.answers.getFreeTechs = () => failed("internal_error");
    await press(inDialog("Resend"));
    const tryAgain = inDialog("Try again");
    const look = isV4(tryAgain);
    api.answers.getFreeTechs = freeTechs;

    await press(tryAgain);

    expect(look).toBe(true);
    expect(inDialog("Try again")).toBeUndefined();
    expect(words(dialog())).toContain("Mike");
  });

  it("Given Correct the amount, when Change is pressed by the tech share, then the percent can be changed, as before", async () => {
    await openJob(<JobsPage />, doneJob());
    await press(inDialog("Correct the amount"));
    const change = inDialog("Change");
    const look = isV4(change);

    await press(change);
    await press(inDialog("Raise share"));

    expect(look).toBe(true);
    expect(words(inDialog("Raise share")?.parentElement)).toContain("36%");
  });
});

// Spec: agent-os/specs/2026-12-24-1100-web-no-business (B566), "A refused write says why and reads again":
// what the job's panel sends. The whole Jobs page with its hooks in happy-dom; the API and the signed in
// person are fakes (test/jobs-page.fake.tsx). A close's photo: close-job-photo; a correction in Money:
// features/money; a Download: features/notifications.
import type { JobsTableRow } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CLOSER,
  closeAnswers,
  closeButton,
  fill,
  inPanel,
  omar,
  openJob,
  panel,
  pick,
  startClose,
} from "../../../test/close-job.fake";
import {
  A,
  api,
  assignTo,
  auth,
  button,
  dialog,
  doneJob,
  failed,
  footerButtons,
  freeTechs,
  inDialog,
  job,
  kevin,
  later,
  moneyPreview,
  ok,
  press,
  sentTo,
  settle,
  setUp,
  sharePreview,
  tearDown,
  wait,
  words,
} from "../../../test/jobs-page.fake";
import { refused, saveNewTime } from "../../../test/late-edit.fake";
import { cancelCheck, inCheck, pageLine } from "../../../test/late-refusals.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const REFUSALS = ["not_found", "permission_denied", "no_business"];
const NO_ACCESS = ["permission_denied", "no_business"];
const refusal = (code: string) => refused(code === "not_found" ? 404 : 403, code);
const serverError = () => refused(500, "internal_error");
const JOB_GONE = "This job is no longer there.";

/** How often the list and the open job were read. */
const reads = () => [api.asked.length, sentTo("getJobDetail").length];
/** Does `act`; true for the list and for the job when it was read again. */
async function readAgainAfter(act: () => Promise<void>) {
  const before = reads();
  await act();
  return reads().map((count, at) => count > (before[at] ?? 0));
}
const open = (row: JobsTableRow) => openJob(<JobsPage />, row);

beforeEach(() => {
  setUp();
  auth.businesses = { [A]: CLOSER };
  closeAnswers();
  api.answers.getFreeTechs = freeTechs;
  api.answers.previewJobPercent = sharePreview;
  api.answers.previewJobCorrection = () => ok({ preview: moneyPreview() });
});
afterEach(tearDown);

/** Kevin's job, given to Dani. */
async function assign() {
  await open(kevin());
  await press(assignTo("Dani"));
}
/** Kevin's job, sent to the free techs. */
async function sendToFree() {
  await open(kevin());
  const name = footerButtons().find((one) => one.startsWith("Send to"));
  await press(inDialog(name ?? "No Send button"));
}
async function cancel() {
  await open(job());
  await press(inDialog("Cancel job"));
  await press(inCheck("Cancel job"));
}
/** Omar's job, with a share of its own. */
async function changeShare() {
  await open(job());
  await press(inDialog("Change"));
  const custom = [...(dialog()?.querySelectorAll("label") ?? [])].find((one) =>
    words(one).startsWith("Custom for this job"),
  );
  await press(custom?.querySelector("input"));
  await press(button("Raise share"));
  await press(inDialog("Save share"));
}
async function close() {
  await open(omar());
  await startClose();
  await pick("Cash");
  await wait(400);
  await press(closeButton());
}
async function edit() {
  await open(job());
  await saveNewTime();
}
async function correct() {
  await open(doneJob());
  await press(inDialog("Correct the amount"));
  await fill("New amount", "150");
  const reason = [...(dialog()?.querySelectorAll("label") ?? [])].find((one) =>
    words(one).startsWith("Reason"),
  );
  await fill(words(reason), "Wrong price");
  await wait(400);
  await press(inDialog("Save correction"));
}

/** The write's answer waits, so what is read after it can be told from what is read to open the job. */
async function answerLater(route: string, write: () => Promise<void>, answer: unknown) {
  const sent = later();
  api.answers[route] = () => sent.promise;
  await write();
  expect(sentTo(route)).toHaveLength(1);
  return readAgainAfter(async () => {
    sent.answer(answer);
    await settle();
  });
}

describe("a refused write says why and reads again", () => {
  it('Given an assign gets `no_business`, then it says "This job is no longer there."', async () => {
    await answerLater("assignJob", assign, refusal("no_business"));

    expect(panel()).toContain("Couldn't assign the job");
    expect(panel()).toContain(JOB_GONE);
  });

  it('Given a send gets `no_business`, then it says "This job is no longer there."', async () => {
    const readAgain = await answerLater("sendOffers", sendToFree, refusal("no_business"));

    expect(panel()).toContain(JOB_GONE);
    expect(inPanel("Try again")).toBeUndefined();
    expect(readAgain).toEqual([true, true]);
  });

  it.each([
    ["an assign", "assignJob", assign],
    ["a send", "sendOffers", sendToFree],
  ] as const)(
    'Given %s gets `no_business`, then it says "This job is no longer there.", also after its panel closed',
    async (_name, route, write) => {
      await answerLater(
        route,
        async () => {
          await write();
          await press(inDialog("Close"));
        },
        refusal("no_business"),
      );

      expect(dialog()).toBeNull();
      expect(pageLine()).toContain(JOB_GONE);
    },
  );

  it('Given a cancel gets `no_business`, then it says "You can\'t cancel jobs in this business." with no Try again, and the jobs are read again', async () => {
    const readAgain = await answerLater("cancelJob", cancel, refusal("no_business"));

    expect(words(cancelCheck())).toContain("You can't cancel jobs in this business.");
    expect(inCheck("Try again")).toBeUndefined();
    expect(readAgain).toEqual([true, true]);
  });

  it.each(REFUSALS)(
    'Given a tech share is refused (%s), then it says "This job is no longer available." and the jobs are read again',
    async (code) => {
      const readAgain = await answerLater("setJobPercent", changeShare, refusal(code));

      expect(panel()).toContain("This job is no longer available.");
      expect(readAgain).toEqual([true, true]);
    },
  );

  it.each(NO_ACCESS)(
    "Given a close gets %s, then there is no Try again and the jobs are read again",
    async (code) => {
      const readAgain = await answerLater("closeJob", close, refusal(code));

      expect(panel()).toContain("You can't close this job.");
      expect(inPanel("Try again")).toBeUndefined();
      expect(readAgain).toEqual([true, true]);
    },
  );

  // A guard: it holds today.
  it("Given a close gets `not_found`, then it says the job changed, as today (guard)", async () => {
    const readAgain = await answerLater("closeJob", close, refusal("not_found"));

    expect(panel()).toContain("This job changed. Nothing was saved from here.");
    expect(readAgain).toEqual([true, true]);
  });

  it.each(NO_ACCESS)(
    'Given an edit gets %s, then it says "You can\'t edit jobs in this business." and the jobs are read again',
    async (code) => {
      const readAgain = await answerLater("editJob", edit, refusal(code));

      expect(panel()).toContain("You can't edit jobs in this business.");
      expect(readAgain).toEqual([true, true]);
    },
  );

  it.each(REFUSALS)(
    "Given a correction is refused in the job panel (%s), then its words are as today and what is on screen is read again",
    async (code) => {
      const readAgain = await answerLater("correctJobAmount", correct, refusal(code));

      expect(panel()).toContain("This job can't be corrected now.");
      expect(readAgain).toEqual([true, true]);
    },
  );
});

describe("a 500", () => {
  // Guards: they hold today.
  it.each([
    ["an assign", "assignJob", assign, "Something went wrong. Pick a tech again.", false],
    ["a send", "sendOffers", sendToFree, "Couldn't send the job", false],
    ["a cancel", "cancelJob", cancel, "Couldn't cancel the job", true],
    ["a tech share", "setJobPercent", changeShare, "Couldn't save the share. Try again.", false],
    ["a close", "closeJob", close, "Something went wrong. What you typed is still here.", true],
    ["an edit", "editJob", edit, "Couldn't save the changes. Try again.", false],
    ["a correction", "correctJobAmount", correct, "The correction didn't save. Try again.", false],
  ] as const)(
    "Given any write above gets a 500, then its words and Try again are as today (guard): %s",
    async (_name, route, write, text, hasTryAgain) => {
      await answerLater(route, write, serverError());

      expect(words(document.body)).toContain(text);
      expect(button("Try again") !== undefined).toBe(hasTryAgain);
    },
  );
});

// Spec: agent-os/specs/2026-12-25-1831-time-limit-and-offline (B604)
describe("no answer", () => {
  it.each([
    ["an edit", "editJob", edit, "Couldn't save the changes"],
    ["a correction", "correctJobAmount", correct, "The correction didn't save"],
  ] as const)(
    "Given %s on the web with no answer, then it says we can't tell if it worked, not that it did not save",
    async (_name, route, write, claim) => {
      await answerLater(route, write, failed("service_unavailable"));

      expect(words(document.body)).toContain(
        "We can't tell if this worked. Check your connection and try again.",
      );
      expect(words(document.body)).not.toContain(claim);
    },
  );
});

// Spec: agent-os/specs/2026-12-26-1500-job-panel-refused (B733): a check open when the job is refused is
// closed for good, and an open Edit job goes. The whole Jobs page on the app's query client; the API and
// the signed in person are fakes. Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import type { JobsTableRow } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  OnAppClient,
  REFUSALS,
  refuse,
  seenSince,
  startAppClient,
  typeInPanel,
} from "../../../test/after-refusal.fake";
import { CLOSER, closeAnswers, fill, omar, openJob } from "../../../test/close-job.fake";
import {
  A,
  api,
  assignTo,
  auth,
  checkOf,
  detailsOf,
  dialog,
  doneJob,
  failed,
  freeTechs,
  inDialog,
  kevin,
  later,
  moneyPreview,
  ok,
  press,
  section,
  settle,
  setUp,
  sharePreview,
  tearDown,
  wait,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const Page = () => (
  <OnAppClient>
    <JobsPage />
  </OnAppClient>
);
const NOT_OPEN = "This job didn't open";
const BUSY = "is busy then";
const title = () => words(dialog()?.querySelector("h2"));
const setDetail = (answer: () => unknown) => {
  api.answers.getJobDetail = answer;
};
/** Try again, and the API reads the job. */
async function readAgain(row: JobsTableRow) {
  setDetail(detailsOf([row]) as () => unknown);
  await press(inDialog("Try again"));
}

async function openTechBusy() {
  api.answers.assignJob = () => failed("tech_busy");
  const row = await openJob(<Page />, kevin());
  await press(assignTo("Dani"));
  return row;
}
async function openCancel() {
  const row = await openJob(<Page />, omar());
  await press(inDialog("Cancel job"));
  return row;
}
async function openParts() {
  api.answers.correctJobAmount = () => failed("parts_above_amount_not_confirmed");
  const row = await openJob(<Page />, doneJob());
  await press(inDialog("Correct the amount"));
  await typeInPanel("New price", "5");
  await typeInPanel("Reason", "Wrong price");
  await wait(400);
  await press(inDialog("Save correction"));
  return row;
}
async function openPhoto() {
  const photo = {
    attachmentId: "0193b6a0-7c00-7000-8000-0000000000f1",
    url: "https://storage.example.invalid/sign/a.jpg",
    expiresAt: "2026-12-22T21:00:00.000Z",
    takenAt: "2026-12-22T16:00:00.000Z",
    takenBy: "Mike Tan",
  };
  api.answers.getJobClosePhoto = () => ok({ photo });
  const row = await openJob(<Page />, doneJob());
  await press(section("Photo of the finished work")?.querySelector<HTMLElement>("button"));
  return row;
}
async function openEdit() {
  const row = await openJob(<Page />, omar());
  await press(inDialog("Edit job"));
  return row;
}
async function openEditBusy() {
  api.answers.editJob = () => failed("tech_busy");
  const row = await openEdit();
  await fill("Price", "150");
  await press(inDialog("Save changes"));
  return row;
}

beforeEach(() => {
  setUp();
  auth.businesses = { [A]: CLOSER };
  closeAnswers();
  api.answers.getFreeTechs = freeTechs;
  api.answers.previewJobPercent = sharePreview;
  api.answers.previewJobCorrection = () => ok({ preview: moneyPreview() });
  startAppClient();
});
afterEach(tearDown);

describe.each([
  ["Tech busy", BUSY, openTechBusy],
  ["Cancel this job?", "Cancel this job?", openCancel],
  ["the parts check of a correction", "Parts cost more than the job", openParts],
  ["the full size photo", "Rekey, 4 locks ·", openPhoto],
  ["Edit job's Tech busy", BUSY, openEditBusy],
])("%s open when the job is refused", (_name, check, open) => {
  it.each(REFUSALS)(
    "Given a check is open, when the detail is refused (%s) and Try again reads the job, then the check doesn't come back",
    async (code) => {
      const row = await open();
      const held = checkOf(check);

      await refuse(setDetail, code);
      const refused = title();
      await readAgain(row);

      expect(held).toBeDefined();
      expect(refused).toBe(NOT_OPEN);
      expect(title()).not.toBe(NOT_OPEN);
      expect(checkOf(check)).toBeUndefined();
    },
  );
});

it("Given an assign on its way, when the job is refused, then told the tech is busy, and read again, then no check opens", async () => {
  const answer = later();
  api.answers.assignJob = () => answer.promise;
  const row = await openJob(<Page />, kevin());
  await press(assignTo("Dani"));

  await refuse(setDetail, "permission_denied");
  answer.answer(failed("tech_busy"));
  await settle();
  await readAgain(row);

  expect(title()).toBe("Kevin Brooks");
  expect(checkOf(BUSY)).toBeUndefined();
});

// A guard: it holds today.
it.each(REFUSALS)(
  "Given Edit job is open, when the detail is refused (%s), then the form goes with all it says of the job",
  async (code) => {
    const row = await openEdit();
    const texts = ["Edit job", `#${row.number}`, "Start time"];
    const held = texts.filter((text) => words(dialog()).includes(text));

    await refuse(setDetail, code);

    expect(held).toEqual(texts);
    expect(seenSince(texts, "panel")).toEqual([]);
    expect(title()).toBe(NOT_OPEN);
  },
);

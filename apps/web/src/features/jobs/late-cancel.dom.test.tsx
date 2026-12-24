// Spec: agent-os/specs/2026-12-24-0733-web-late-refusals (B587): a cancel refused after its check went. The
// whole Jobs page with its hooks in happy-dom; the API and the signed in person are fakes
// (test/late-refusals.fake.tsx). The words are the table in shape.md.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  A,
  api,
  auth,
  dialog,
  host,
  inDialog,
  named,
  press,
  sentTo,
  setUp,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { refused } from "../../../test/late-edit.fake";
import {
  calls,
  cancelCheck,
  closePanel,
  EDITOR,
  onItsWay,
  openRow,
  pageLine,
  refusalOf,
  refusedLate,
  title,
  typedReason,
  typeReason,
} from "../../../test/late-refusals.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const { cancel } = calls;
const { reason: DONE } = cancel.refusal;
const NO_ACCESS = "You can't cancel jobs in this business.";

beforeEach(() => {
  setUp();
  auth.businesses = { [A]: EDITOR };
});
afterEach(tearDown);

it("Given a cancel on its way and its panel closed, when it is refused, then a line on the page names the job and says why, until Close is pressed", async () => {
  const { line } = await refusedLate(<JobsPage />, cancel);
  expect(dialog()).toBeNull();
  expect(pageLine()).toContain(line);
  expect(pageLine()).toContain(DONE);

  await press(named(host, "Close"));

  expect(words(host)).not.toContain(line);
  expect(sentTo("cancelJob")).toHaveLength(1);
});

it.each([
  ["`not_found`", refused(404, "not_found"), "This job is no longer available."],
  ["`illegal_status_change`", refused(409, "illegal_status_change"), DONE],
  ["`permission_denied`", refused(403, "permission_denied"), NO_ACCESS],
  ["`no_business`", refused(403, "no_business"), NO_ACCESS],
  [
    "no answer",
    refused(503, "service_unavailable"),
    "No answer came back. Open the job to see if it was canceled.",
  ],
  [
    "`internal_error`",
    refused(500, "internal_error"),
    "Something went wrong. Open the job to see if it was canceled.",
  ],
  [
    "anything else",
    refused(429, "rate_limited"),
    "Something went wrong. Open the job to cancel it again.",
  ],
])(
  "Given a late cancel answer of %s, then the line has the words of `shape.md` for it",
  async (_answer, result, reason) => {
    const { line } = await refusedLate(<JobsPage />, cancel, result);

    expect(pageLine()).toContain(line);
    expect(pageLine()).toContain(reason);
  },
);

it("Given Keep job was pressed while it was sent, when the cancel is refused, then the job's panel says so, and the page does not", async () => {
  const { line, answer } = await onItsWay(<JobsPage />, cancel);
  await cancel.leave();

  await answer(refusalOf(cancel));

  expect(title()).toBe("Omar Haddad");
  expect(words(dialog())).toContain(line);
  expect(words(dialog())).toContain(DONE);
  expect(words(host)).not.toContain(line);
});

it("Given Cancel this job? is open again on that job when the old refusal comes, then the check stays as it is, and the line is on the job behind it", async () => {
  const { line, answer } = await onItsWay(<JobsPage />, cancel);
  await cancel.leave();
  await press(inDialog("Cancel job"));
  await typeReason("Moved away");
  const fresh = words(cancelCheck());

  await answer(refusalOf(cancel));

  expect(fresh).toContain("Cancel this job?");
  expect(words(cancelCheck())).toBe(fresh);
  expect(typedReason()).toBe("Moved away");
  expect(words(dialog())).toContain(line);
  expect(words(host)).not.toContain(line);
});

it.each([
  ["is refused", refusalOf(cancel)],
  ["works", cancel.works()],
])(
  "Given Cancel this job? is open on another job with a typed reason, when the first job's cancel %s, then that check and its reason stay",
  async (_how, result) => {
    const { other, answer } = await onItsWay(<JobsPage />, cancel);
    await closePanel(cancel);
    await openRow(other);
    await press(inDialog("Cancel job"));
    await typeReason("Moved away");
    const fresh = words(cancelCheck());

    await answer(result);

    expect(fresh).toContain("Cancel this job?");
    expect(words(cancelCheck())).toBe(fresh);
    expect(typedReason()).toBe("Moved away");
    expect(title()).toBe("Kevin Brooks");
  },
);

// A guard: it holds before B587 too.
it("Given a cancel on its way and its panel closed, when it works, then no line shows and the jobs are read again", async () => {
  const { line, answer } = await onItsWay(<JobsPage />, cancel);
  await closePanel(cancel);
  const reads = api.asked.length;

  await answer(cancel.works());

  expect(pageLine()).toBe("");
  expect(words(host)).not.toContain(line);
  expect(api.asked.length).toBeGreaterThan(reads);
});

it('Given Cancel this job? is open again on that job when the old cancel works, then the check closes and the panel says "Job canceled."', async () => {
  const { answer } = await onItsWay(<JobsPage />, cancel);
  await cancel.leave();
  await press(inDialog("Cancel job"));
  await typeReason("Moved away");

  await answer(cancel.works());

  expect(cancelCheck()).toBeFalsy();
  expect(title()).toBe("Omar Haddad");
  expect(words(dialog())).toContain("Job canceled.");
});

// A guard: it holds before too.
it('Given Keep job was pressed while it was sent, when the cancel works, then the job\'s panel says "Job canceled."', async () => {
  const { answer } = await onItsWay(<JobsPage />, cancel);
  await cancel.leave();

  await answer(cancel.works());

  expect(title()).toBe("Omar Haddad");
  expect(words(dialog())).toContain("Job canceled.");
});

it("Given another job's panel says \"Job canceled.\", when the first job's cancel works, then it still says so", async () => {
  const { other, answer } = await onItsWay(<JobsPage />, cancel);
  await closePanel(cancel);
  await openRow(other);
  api.answers.cancelJob = cancel.works;
  await cancel.send();
  expect(words(dialog())).toContain("Job canceled.");

  await answer(cancel.works());

  expect(title()).toBe("Kevin Brooks");
  expect(words(dialog())).toContain("Job canceled.");
});

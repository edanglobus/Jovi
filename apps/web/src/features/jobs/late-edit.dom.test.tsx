// Spec: agent-os/specs/2026-12-24-0140-web-panel-checks (B550): an edit refused after its form went. The
// whole Jobs page with its hooks in happy-dom; the API and the signed in person are fakes
// (test/jobs-page.fake.tsx). The words are the table in shape.md.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  auth,
  B,
  detailsOf,
  dialog,
  host,
  inDialog,
  job,
  kevin,
  later,
  named,
  OWNER,
  ok,
  open,
  openButton,
  page,
  press,
  renderAgain,
  rowOf,
  sentTo,
  settle,
  setUp,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { couldntChange, refused, saveNewTime } from "../../../test/late-edit.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const EDITOR = [...OWNER, "job.create"];
const GONE = "This job can't be edited anymore.";
const BUSY = "The tech has another job then.";
const title = () => words(dialog()?.querySelector("h2"));
const openOmar = () => press(openButton(rowOf("Omar Haddad")));

/** Omar's job with a new time on its way; Kevin's is in the list too. */
async function saving() {
  const row = job();
  const rows = [row, kevin()];
  const save = later();
  api.table = () => page(rows);
  api.answers.getJobDetail = detailsOf(rows);
  api.answers.editJob = () => save.promise;
  await open(<JobsPage />);
  await openOmar();
  await saveNewTime();
  return {
    line: couldntChange(row),
    answer: async (result: unknown) => {
      save.answer(result);
      await settle();
    },
  };
}
/** The same, refused after the panel closed. */
async function refusedLate(result: unknown = refused(409, "tech_busy")) {
  const { line, answer } = await saving();
  await press(inDialog("Close"));
  await answer(result);
  return line;
}

beforeEach(() => {
  setUp();
  auth.businesses = { [A]: EDITOR };
});
afterEach(tearDown);

describe("an edit refused late", () => {
  it("Given Edit job was closed with its panel while it saved, when the save is refused, then a line on the page names the job and says why, until Close is pressed", async () => {
    const line = await refusedLate();
    expect(dialog()).toBeNull();
    expect(words(host)).toContain(line);
    expect(words(host)).toContain(BUSY);

    await press(named(host, "Close"));

    expect(words(host)).not.toContain(line);
    expect(sentTo("editJob")).toHaveLength(1);
  });

  it.each([
    ["`tech_busy`", refused(409, "tech_busy"), BUSY],
    [
      "`validation_failed`",
      refused(400, "validation_failed", "Key code is required"),
      "Key code is required",
    ],
    ["404", refused(404, "not_found"), GONE],
    ["`illegal_status_change`", refused(409, "illegal_status_change"), GONE],
    ["403", refused(403, "permission_denied"), "You can't edit jobs in this business."],
    [
      "no answer",
      refused(503, "service_unavailable"),
      "No answer came back. Open the job to see if it changed.",
    ],
    [
      "a 5xx",
      refused(500, "internal_error"),
      "Something went wrong. Open the job to see if it changed.",
    ],
    [
      "anything else",
      refused(429, "rate_limited"),
      "Something went wrong. Open the job to change it again.",
    ],
  ])("Given a late answer of %s, then the line has its words", async (_answer, result, reason) => {
    const line = await refusedLate(result);

    expect(words(host)).toContain(line);
    expect(words(host)).toContain(reason);
  });

  it("Given another job is open when the refusal comes, then the page names the first job and the open panel shows nothing of it", async () => {
    const { line, answer } = await saving();
    await press(inDialog("Close"));
    await press(openButton(rowOf("Kevin Brooks")));

    await answer(refused(409, "tech_busy"));

    expect(words(host)).toContain(line);
    expect(title()).toBe("Kevin Brooks");
    expect(words(dialog())).not.toContain("Couldn't change");
    expect(words(dialog())).not.toContain(BUSY);
  });

  it("Given Cancel went back to the job while it saved, when the save is refused, then the job's panel says so, and the page does not", async () => {
    const { line, answer } = await saving();
    await press(inDialog("Cancel"));

    await answer(refused(409, "tech_busy"));

    expect(title()).toBe("Omar Haddad");
    expect(words(dialog())).toContain(line);
    expect(words(dialog())).toContain(BUSY);
    expect(words(host)).not.toContain(line);
  });

  it("Given Edit job is open again on that job when the old refusal comes, then the new form stays as it is, and the line shows on the job after Cancel", async () => {
    const { line, answer } = await saving();
    await press(inDialog("Cancel"));
    await press(inDialog("Edit job"));
    // The old save ends, and with it the word on the button.
    const fresh = words(dialog()).replace("Saving", "Save changes");

    await answer(refused(409, "tech_busy"));
    const after = words(dialog());
    await press(inDialog("Cancel"));

    expect(fresh).toContain("Edit job");
    expect(after).toBe(fresh);
    expect(title()).toBe("Omar Haddad");
    expect(words(dialog())).toContain(line);
  });

  it("Given the save was refused as busy, when the panel closes before the busy check shows, then the page says so too", async () => {
    const { line, answer } = await saving();
    const day = later();
    api.answers.getCalendar = () => day.promise;
    await answer(refused(409, "tech_busy"));
    await press(inDialog("Close"));

    day.answer(ok({ jobs: [] }));
    await settle();

    expect(words(host)).toContain(line);
    expect(words(host)).toContain(BUSY);
  });

  it("Given a late refusal on the page, when that job is opened, then the line is gone", async () => {
    const line = await refusedLate();
    const before = words(host);

    await openOmar();

    expect(before).toContain(line);
    expect(title()).toBe("Omar Haddad");
    expect(words(host)).not.toContain(line);
  });

  it("Given Edit job was closed while it saved, when it is saved, then no line shows and the jobs are read again", async () => {
    const { line, answer } = await saving();
    await press(inDialog("Close"));
    const reads = api.asked.length;

    await answer(ok({ job: {}, techNotified: true }));

    expect(words(host)).not.toContain(line);
    expect(api.asked.length).toBeGreaterThan(reads);
  });
});

describe("an edit refused late: permissions", () => {
  it("Given a late refusal of business A's job, when the page shows business B, then the line is gone", async () => {
    const line = await refusedLate();
    const before = words(host);
    api.table = () => page([job({ businessId: B, customerName: "Linda Park" })]);
    auth.businesses = { [B]: EDITOR };

    await renderAgain();

    expect(before).toContain(line);
    expect(words(host)).toContain("Linda Park");
    expect(words(host)).not.toContain(line);
  });
});

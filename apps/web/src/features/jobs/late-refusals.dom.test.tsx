// Spec: agent-os/specs/2026-12-24-0733-web-late-refusals (B587), "Both" and "Permissions": what a late cancel
// and a late Resend share on the Jobs page. The API and the signed in person are fakes
// (test/late-refusals.fake.tsx). Other pages: late-refusals-people and late-refusals-calendar.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  auth,
  B,
  dialog,
  host,
  inDialog,
  job,
  openOnce,
  page,
  press,
  renderAgain,
  sentTo,
  setUp,
  shown,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { refused } from "../../../test/late-edit.fake";
import {
  bothCalls,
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
} from "../../../test/late-refusals.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

beforeAll(() => openOnce(<JobsPage />));
beforeEach(() => {
  setUp();
  auth.businesses = { [A]: EDITOR };
});
afterEach(tearDown);

/** The page now shows business B, with Linda's job. */
async function showB() {
  api.table = () => page([job({ businessId: B, customerName: "Linda Park" })]);
  auth.businesses = { [B]: EDITOR };
  await renderAgain();
}

describe.each(bothCalls)("a %s refused late", (_name, call) => {
  it("Given another job is open when the refusal comes, then the page names the first job and the open panel shows nothing of it", async () => {
    const { other, line, answer } = await onItsWay(<JobsPage />, call);
    await closePanel(call);
    await openRow(other);

    await answer(refusalOf(call));

    expect(pageLine()).toContain(line);
    expect(title()).toBe(other.customerName);
    expect(words(dialog())).not.toContain(call.failed);
    expect(words(dialog())).not.toContain(call.refusal.reason);
  });

  it("Given the panel closed straight from its check or list, when the refusal comes, then the page names the job and says why", async () => {
    const { line, answer } = await onItsWay(<JobsPage />, call);
    await press(inDialog("Close"));
    expect(dialog()).toBeNull();

    await answer(refusalOf(call));

    expect(pageLine()).toContain(line);
    expect(pageLine()).toContain(call.refusal.reason);
  });

  it("Given one on its way with no answer, when it is sent for another job, then that one is sent and lands too, and the first one's refusal still names its job", async () => {
    const { other, line, answer } = await onItsWay(<JobsPage />, call);
    await closePanel(call);
    await openRow(other);
    api.answers[call.route] = call.works;

    await call.send();
    const sent = sentTo(call.route).length;
    const left = call.sendButton();
    await answer(refusalOf(call));

    expect(sent).toBe(2);
    expect(left).toBeUndefined();
    expect(title()).toBe(other.customerName);
    expect(pageLine()).toContain(line);
  });

  // A guard: it holds before too.
  it("Given one on its way and its check or list open again on that job, then it can't be sent twice", async () => {
    await onItsWay(<JobsPage />, call);
    await call.leave();

    await call.send();

    const left = call.sendButton();
    expect(left?.hasAttribute("disabled") || left?.getAttribute("aria-disabled")).toBeTruthy();
    expect(sentTo(call.route)).toHaveLength(1);
  });

  it("Given a late refusal on the page, when that job is opened, then the line is gone", async () => {
    const { row, line } = await refusedLate(<JobsPage />, call);
    const before = pageLine();

    await openRow(row);

    expect(before).toContain(line);
    expect(title()).toBe(row.customerName);
    expect(words(host)).not.toContain(line);
  });

  it("Given a late refusal of business A's job, when the page shows business B, then the line is gone", async () => {
    const { line } = await refusedLate(<JobsPage />, call);
    const before = pageLine();

    await showB();

    expect(before).toContain(line);
    expect(words(host)).toContain("Linda Park");
    expect(shown()).not.toContain(line);
  });

  // A guard: it holds before B587 too.
  it("Given a refusal of A's job that comes while the page shows business B, then nothing of it shows", async () => {
    const { answer } = await onItsWay(<JobsPage />, call);
    await closePanel(call);
    await showB();

    await answer(refusalOf(call));

    expect(words(host)).toContain("Linda Park");
    expect(shown()).not.toContain(call.failed);
    expect(shown()).not.toContain(call.refusal.reason);
  });
});

// Guards: they hold before B587 too.
describe("a refusal in its own place", () => {
  it("Given a refusal while its own check is open, then it shows there as before, and no line shows on the page", async () => {
    const { answer } = await onItsWay(<JobsPage />, calls.cancel);

    await answer(refusalOf(calls.cancel));

    expect(words(cancelCheck())).toContain(calls.cancel.refusal.reason);
    expect(pageLine()).toBe("");
  });

  it("Given a refusal while its own list is open, then it shows there as before, and no line shows on the page", async () => {
    const { answer } = await onItsWay(<JobsPage />, calls.resend);

    await answer(refused(503, "service_unavailable"));

    expect(words(dialog())).toContain("Resend to");
    expect(words(dialog())).toContain("Couldn't resend");
    expect(words(dialog())).toContain("Try again");
    expect(pageLine()).toBe("");
  });
});

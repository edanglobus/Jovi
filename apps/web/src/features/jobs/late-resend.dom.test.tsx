// Spec: agent-os/specs/2026-12-24-0733-web-late-refusals (B587): a Resend refused after its list went. The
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
  closePanel,
  EDITOR,
  isPicked,
  onItsWay,
  openRow,
  pageLine,
  pickTech,
  refusalOf,
  refusedLate,
  techRefused,
  title,
} from "../../../test/late-refusals.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const { resend } = calls;
const { reason: TAKEN } = resend.refusal;
const GONE = "This job is no longer there.";
const SENT = "Offer sent again";
const OTHER = "Something went wrong. Open the job to resend it.";

beforeEach(() => {
  setUp();
  auth.businesses = { [A]: EDITOR };
});
afterEach(tearDown);

it("Given a Resend on its way and its panel closed, when it is refused, then a line on the page names the job and says why, until Close is pressed", async () => {
  const { line } = await refusedLate(<JobsPage />, resend);
  expect(dialog()).toBeNull();
  expect(pageLine()).toContain(line);
  expect(pageLine()).toContain(TAKEN);

  await press(named(host, "Close"));

  expect(words(host)).not.toContain(line);
  expect(sentTo("sendOffers")).toHaveLength(1);
});

it.each([
  ["`no_techs`", refused(409, "no_techs"), "No one else can take it right now"],
  ["`job_not_open`", refused(409, "job_not_open"), TAKEN],
  [
    "`validation_failed` that names a tech",
    techRefused(),
    "A tech you picked can't get offers now. Open the job to pick again.",
  ],
  ["`not_found`", refused(404, "not_found"), GONE],
  ["`permission_denied`", refused(403, "permission_denied"), GONE],
  ["`no_business`", refused(403, "no_business"), GONE],
  [
    "no answer",
    refused(503, "service_unavailable"),
    "No answer came back. Open the job to see if it was sent.",
  ],
  [
    "`internal_error`",
    refused(500, "internal_error"),
    "Something went wrong. Open the job to see if it was sent.",
  ],
  ["anything else", refused(429, "rate_limited"), OTHER],
  ["`validation_failed` that names no tech", refused(400, "validation_failed"), OTHER],
])(
  "Given a late Resend answer of %s, then the line has the words of `shape.md` for it, and no tech's name",
  async (_answer, result, reason) => {
    const { line } = await refusedLate(<JobsPage />, resend, result);

    expect(pageLine()).toContain(line);
    expect(pageLine()).toContain(reason);
    expect(pageLine()).not.toMatch(/Dani|Mike/);
  },
);

it("Given Cancel went back to the job while it was sent, when the Resend is refused, then the job's panel says so, and the page does not", async () => {
  const { line, answer } = await onItsWay(<JobsPage />, resend);
  await resend.leave();

  await answer(refusalOf(resend));

  expect(title()).toBe("Kevin Brooks");
  expect(words(dialog())).toContain(line);
  expect(words(dialog())).toContain(TAKEN);
  expect(words(host)).not.toContain(line);
});

it("Given Resend to is open again on that job when the old refusal comes, then the list and its picks stay as they are, and the line shows on the job after Cancel", async () => {
  const { line, answer } = await onItsWay(<JobsPage />, resend);
  await resend.leave();
  await press(inDialog("Resend"));
  await pickTech("Mike");
  // The old send ends, and with it the word on the button.
  const fresh = words(dialog()).replace("Sending", "Resend to 1");

  await answer(refusalOf(resend));
  const after = { words: words(dialog()), dani: isPicked("Dani"), mike: isPicked("Mike") };
  // Before Cancel: a list that went has none to press.
  expect(fresh).toContain("Resend to");
  expect(after).toEqual({ words: fresh, dani: false, mike: true });
  await press(inDialog("Cancel"));

  expect(title()).toBe("Kevin Brooks");
  expect(words(dialog())).toContain(line);
  expect(words(host)).not.toContain(line);
});

it.each([
  [
    "no answer",
    refused(503, "service_unavailable"),
    "No answer came back. Open the job to see if it was sent.",
  ],
  [
    "`internal_error`",
    refused(500, "internal_error"),
    "Something went wrong. Open the job to see if it was sent.",
  ],
])(
  "Given Resend to is open again on that job when the old one ends with %s, then the list says it may have been sent, its picks stay, and so does the job after Cancel",
  async (_answer, result, reason) => {
    const { line, answer } = await onItsWay(<JobsPage />, resend);
    await resend.leave();
    await press(inDialog("Resend"));
    await pickTech("Mike");

    await answer(result);

    const said = words(dialog()?.querySelector('[role="alert"]'));
    expect(words(dialog())).toContain("Resend to");
    expect(said).toContain(line);
    expect(said).toContain(reason);
    expect(isPicked("Mike")).toBe(true);
    expect(resend.sendButton()?.hasAttribute("disabled")).toBe(false);
    await press(inDialog("Cancel"));
    expect(title()).toBe("Kevin Brooks");
    expect(words(dialog())).toContain(reason);
    expect(words(host)).not.toContain(line);
  },
);

it("Given a Resend on its way and its panel closed, when it works, then no line shows and the jobs are read again", async () => {
  const { line, answer } = await onItsWay(<JobsPage />, resend);
  await press(inDialog("Close"));
  const reads = api.asked.length;

  await answer(resend.works());

  expect(pageLine()).toBe("");
  expect(words(host)).not.toContain(line);
  expect(api.asked.length).toBeGreaterThan(reads);
});

it("Given Resend to is open again on that job when the old Resend works, then the list closes and the panel says it was sent", async () => {
  const { answer } = await onItsWay(<JobsPage />, resend);
  await resend.leave();
  await press(inDialog("Resend"));
  await pickTech("Mike");

  await answer(resend.works());

  expect(title()).toBe("Kevin Brooks");
  expect(words(dialog())).not.toContain("Resend to");
  expect(words(dialog())).toContain(SENT);
});

it("Given Cancel went back to the job while it was sent, when the Resend works, then the panel says it was sent, until Resend is pressed", async () => {
  const { answer } = await onItsWay(<JobsPage />, resend);
  await resend.leave();

  await answer(resend.works());
  expect(words(dialog())).toContain(SENT);
  await press(inDialog("Resend"));
  await press(inDialog("Cancel"));

  expect(title()).toBe("Kevin Brooks");
  expect(words(dialog())).not.toContain(SENT);
});

// A guard: it holds before too.
it("Given Resend to is open on another job when the first job's Resend works, then that list and its picks stay", async () => {
  const { other, answer } = await onItsWay(<JobsPage />, resend);
  await closePanel(resend);
  await openRow(other);
  await press(inDialog("Resend"));
  await pickTech("Mike");
  const fresh = words(dialog());

  await answer(resend.works());

  expect(fresh).toContain("Resend to");
  expect(words(dialog())).toBe(fresh);
  expect(isPicked("Mike")).toBe(true);
});

it("Given a Resend with no answer (B698), when Try again or the button is pressed, then the same key goes; on a list opened again, a new one", async () => {
  const { answer } = await onItsWay(<JobsPage />, resend);
  await answer(refused(503, "service_unavailable"));
  api.answers.sendOffers = () => refused(503, "service_unavailable");
  await press(inDialog("Try again"));
  await press(inDialog("Resend to 1"));
  await resend.leave();
  await press(inDialog("Resend"));
  await pickTech("Dani");

  await press(inDialog("Resend to 1"));

  const [first, ...rest] = sentTo("sendOffers").map((one) => one.input.idempotencyKey);
  expect(first).toEqual(expect.any(String));
  expect(rest.slice(0, 2)).toEqual([first, first]);
  expect(rest[2]).toEqual(expect.any(String));
  expect(rest[2]).not.toBe(first);
});

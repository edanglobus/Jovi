// Spec: agent-os/specs/2026-12-26-1130-refusal-forgets-customer (B700): a close that worked while the job, or
// the page, was refused. The whole page on the app's query client; the API and the signed in person are
// fakes. Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import { act } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  askAgain,
  OnAppClient,
  REFUSALS,
  refusal,
  refuse,
  seenSince,
  startAppClient,
} from "../../../test/after-refusal.fake";
import {
  CLOSER,
  closeAnswers,
  closeButton,
  closed,
  omar,
  openJob,
  panel,
  pick,
  startClose,
} from "../../../test/close-job.fake";
import {
  A,
  api,
  auth,
  B,
  button,
  detailsOf,
  dialog,
  later,
  openButton,
  openOnce,
  PANEL,
  page,
  press,
  renderAgain,
  rowOf,
  settle,
  setUp,
  shown,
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
type Input = Parameters<typeof closed>[0];
type Set = (answer: () => unknown) => void;
const setDetail: Set = (answer) => {
  api.answers.getJobDetail = answer;
};
const setTable: Set = (answer) => {
  api.table = answer;
};
const SAID = "Job closed";
const OTHER = "0193b6a0-7c00-7000-8000-0000000007b2";
/** The page's own banners: not what the panel says. */
const onPage = () =>
  [...document.querySelectorAll(".banner")]
    .filter((one) => one.closest(PANEL) === null)
    .map((one) => words(one.querySelector(".banner-title")));

/** Omar's job with its close on the way; the returned function answers it as the API does. */
async function closeOnItsWay() {
  auth.businesses = { [A]: CLOSER };
  closeAnswers();
  const row = await openJob(<Page />, omar());
  return Object.assign(await sendClose(), { row });
}

/** Closes the open job; the returned function answers it as the API does. */
async function sendClose() {
  await startClose();
  await pick("Cash");
  await wait(400);
  const held = later();
  let sent: Input = {};
  api.answers.closeJob = (input: Input) => {
    sent = input;
    return held.promise;
  };
  await press(closeButton());
  return async () => {
    await act(async () => held.answer(closed(sent)));
    await settle();
  };
}

beforeAll(() => openOnce(<JobsPage />));
beforeEach(() => {
  setUp();
  startAppClient();
});
afterEach(tearDown);

describe("A close that worked after a refusal", () => {
  it.each(REFUSALS)(
    'Given a close on its way and the open job\'s detail is refused (%s), when the close works, then the page says "Job closed" with no customer or amount',
    async (code) => {
      const land = await closeOnItsWay();
      await refuse(setDetail, code);
      const before = onPage();

      await land();

      expect(before).toEqual([]);
      expect(onPage()).toEqual([SAID]);
      const banner = words(document.querySelector(".banner"));
      expect(banner).not.toContain("Omar");
      expect(banner).not.toContain("130");
    },
  );

  it.each(REFUSALS)(
    'Given a close on its way and Jobs is refused (%s), when the close works, then the page says "Job closed", and Close takes the line away',
    async (code) => {
      const land = await closeOnItsWay();
      await refuse(setTable, code);
      setDetail(() => refusal(code));

      await land();
      const said = onPage();
      await press(button("Close"));

      expect(said).toEqual([SAID]);
      expect(seenSince(["Omar Haddad"])).toEqual([]);
      expect(onPage()).toEqual([]);
    },
  );

  it.each(
    REFUSALS.flatMap((code) => [
      ["the job's", code, setDetail] as const,
      ["the list's", code, setTable] as const,
    ]),
  )(
    'Given a close that worked, when the reads after it are refused (%s, %s), then the page says "Job closed"',
    async (_which, code, set) => {
      const land = await closeOnItsWay();
      set(() => refusal(code));

      await land();

      expect(onPage()).toEqual([SAID]);
    },
  );

  it.each([
    ["in view", [SAID]],
    ["refused too", [SAID, SAID]],
  ])(
    "Given a close that worked after a refusal, when another job is closed (%s), then the first line stays, and Close takes one line away",
    async (how, lines) => {
      const land = await closeOnItsWay();
      const james = omar({ id: OTHER, customerName: "James Carter", number: 1002 });
      setTable(() => page([land.row, james]));
      await refuse(setDetail, "not_found");
      await land();
      const first = onPage();
      const answers = detailsOf([james]);
      setDetail(answers as () => unknown);
      await press(openButton(rowOf("James Carter")));
      const next = await sendClose();
      if (how === "refused too") await refuse(setDetail, "not_found");

      await next();
      const both = onPage();
      await press(button("Close"));

      expect(first).toEqual([SAID]);
      expect(both).toEqual(lines);
      expect(onPage()).toEqual(lines.slice(1));
    },
  );

  it('Given a close that worked after a refusal, when the job is read again, then the line goes and the panel says "Job closed"', async () => {
    const land = await closeOnItsWay();
    await refuse(setDetail, "permission_denied");
    await land();
    const said = onPage();
    setDetail(detailsOf([{ ...land.row, status: "done" }]) as () => unknown);

    await askAgain();

    expect(said).toEqual([SAID]);
    expect(onPage()).toEqual([]);
    expect(panel()).toContain(SAID);
  });

  // A guard: it holds today.
  it("Given a close on its way and the person closed the panel, when it works, then the page says nothing", async () => {
    const land = await closeOnItsWay();
    await press(document.querySelector<HTMLElement>('[role="dialog"] [aria-label="Close"]'));
    const isShut = dialog() === null;

    await land();

    expect(isShut).toBe(true);
    expect(onPage()).toEqual([]);
  });

  it("Given a close that worked after a refusal, when another business is picked, then the line goes", async () => {
    const land = await closeOnItsWay();
    await refuse(setTable, "no_business");
    await land();
    const said = onPage();
    setTable(() => page([]));
    auth.businesses = { [B]: CLOSER };

    await renderAgain();

    expect(said).toEqual([SAID]);
    expect(shown()).not.toContain(SAID);
  });
});

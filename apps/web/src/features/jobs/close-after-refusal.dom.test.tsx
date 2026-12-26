// Spec: agent-os/specs/2026-12-26-1130-refusal-forgets-customer (B700): a close that worked while the job, or
// the page, was refused. The whole page on the app's query client; the API and the signed in person are
// fakes. Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
  PANEL,
  page,
  press,
  renderAgain,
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
  const land = async () => {
    await act(async () => held.answer(closed(sent)));
    await settle();
  };
  return Object.assign(land, { row });
}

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

  it.each([
    ["the job's", setDetail],
    ["the list's", setTable],
  ])(
    'Given a close that worked, when the reads after it are refused (%s), then the page says "Job closed"',
    async (_which, set) => {
      const land = await closeOnItsWay();
      set(() => refusal("no_business"));

      await land();

      expect(onPage()).toEqual([SAID]);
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

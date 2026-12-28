// Spec: agent-os/specs/2026-12-26-1500-job-panel-refused (B733): a refused job panel keeps nothing of the
// job. The whole Jobs page on the app's query client, every draw looked at (test/after-refusal.fake.tsx);
// the API and the signed in person are fakes. Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import type { JobsTableRow } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  askAgain,
  askInto500,
  OnAppClient,
  REFUSALS,
  refuse,
  seenSince,
  serverError,
  startAppClient,
  typeInPanel,
} from "../../../test/after-refusal.fake";
import {
  backLink,
  CLOSER,
  closeAnswers,
  field,
  fill,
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
  checkOf,
  DANI,
  detailsOf,
  dialog,
  doneJob,
  failed,
  freeTechs,
  inDialog,
  kevin,
  moneyPreview,
  ok,
  open,
  openButton,
  page,
  press,
  rowOf,
  section,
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
const CORRECT = "Correct the amount";
const PARTS = "Parts cost more than the job";
const BUSY = "is busy then";
const CANCEL = "Cancel this job?";
const title = () => words(dialog()?.querySelector("h2"));
const setDetail = (answer: () => unknown) => {
  api.answers.getJobDetail = answer;
};
/** The API reads the job again. */
const giveBack = (row: JobsTableRow) => setDetail(detailsOf([row]) as () => unknown);
// The number is built, never written, so the raw color check skips it.
const numbered = (row: JobsTableRow) => `#${row.number}`;

/** What the panel of James's done job says of it. */
const factsOf = (row: JobsTableRow) => [
  "James Carter",
  "Rekey, 4 locks",
  numbered(row),
  "Done",
  "9:00 AM",
  "Mike Tan",
  "$240.00",
];
const inPanel = (texts: string[]) => texts.filter((text) => panel().includes(text));

/** James's done job with Correct the amount open and a new price typed. */
async function openCorrection(price: string) {
  const row = await openJob(<Page />, doneJob());
  await press(inDialog(CORRECT));
  await typeInPanel("New price", price);
  return row;
}
const newPrice = () =>
  [...(dialog()?.querySelectorAll("label") ?? [])]
    .find((one) => words(one).startsWith("New price"))
    ?.querySelector("input")?.value;

beforeEach(() => {
  setUp();
  auth.businesses = { [A]: CLOSER };
  closeAnswers();
  api.answers.getFreeTechs = freeTechs;
  api.answers.previewJobPercent = sharePreview;
  // The saved amount the panel shows is this one, not the row's.
  const { now } = moneyPreview();
  const preview = moneyPreview({ now: { ...now, amountCents: 24_000 } });
  api.answers.previewJobCorrection = () => ok({ preview });
  startAppClient();
});
afterEach(tearDown);

describe("the job's panel after a refusal", () => {
  it.each(REFUSALS)(
    'Given an open job, when a new read of its detail is refused (%s), then its type, number, status, time, tech and amount leave the panel with the customer, and it says "This job didn\'t open" with Try again',
    async (code) => {
      const facts = factsOf(await openJob(<Page />, doneJob()));
      const held = inPanel(facts);

      await refuse(setDetail, code);

      expect(held).toEqual(facts);
      expect(seenSince(facts, "panel")).toEqual([]);
      expect(title()).toBe(NOT_OPEN);
      expect(inDialog("Try again")).toBeDefined();
    },
  );

  it.each(REFUSALS)(
    "Given that panel (%s), when the next read gets a 500, then none of them comes back, also while it is asked",
    async (code) => {
      const facts = factsOf(await openJob(<Page />, doneJob()));
      await refuse(setDetail, code);

      await askInto500(setDetail);

      expect(seenSince(facts, "panel")).toEqual([]);
      expect(title()).toBe(NOT_OPEN);
    },
  );

  it.each(REFUSALS)(
    "Given that panel (%s), when Try again reads the job, then all of it shows again",
    async (code) => {
      const row = await openJob(<Page />, doneJob());
      const facts = factsOf(row);
      await refuse(setDetail, code);
      const refused = { title: title(), facts: inPanel(facts) };
      giveBack(row);

      await press(inDialog("Try again"));

      expect(refused).toEqual({ title: NOT_OPEN, facts: [] });
      expect(title()).toBe("James Carter");
      expect(inPanel(facts)).toEqual(facts);
    },
  );

  // A guard: it holds today.
  it.each(["after a good read", "from the first read"])(
    "Given the detail gets a 500 with no refusal (%s), then the head stays as it was",
    async (when) => {
      const row = doneJob();
      const head = factsOf(row).filter((text) => text !== "$240.00");
      api.table = () => page([row]);
      if (when === "from the first read") setDetail(serverError);
      else giveBack(row);
      await open(<Page />);
      await press(openButton(rowOf("James Carter")));
      const held = inPanel(head);

      await askInto500(setDetail);

      expect(held).toEqual(head);
      expect(title()).toBe("James Carter");
      expect(inPanel(head)).toEqual(head);
      expect(panel()).not.toContain(NOT_OPEN);
    },
  );
});

describe("a form open when the job is refused", () => {
  it.each(REFUSALS)(
    "Given Correct the amount is open with a typed amount, when the detail is refused (%s), then the form and the saved amounts go, and the typed amount is there once the job is read again",
    async (code) => {
      const row = await openCorrection("150");
      const texts = [CORRECT, "$240.00", numbered(row)];
      const held = inPanel(texts);

      await refuse(setDetail, code);
      const refused = { title: title(), price: newPrice(), seen: seenSince(texts, "panel") };
      giveBack(row);
      await askAgain();

      expect(held).toEqual(texts);
      expect(refused).toEqual({ title: NOT_OPEN, price: undefined, seen: [] });
      expect(title()).toBe(CORRECT);
      expect(newPrice()).toBe("150");
    },
  );

  it.each(REFUSALS)(
    "Given Resend to is open, when the detail is refused (%s), then the list, its techs and its title go",
    async (code) => {
      const row = await openJob(<Page />, kevin({ status: "offered" }), {
        openOffers: [{ techId: DANI, techName: "Dani", sentAt: "2026-12-22T20:00:00.000Z" }],
      });
      await press(inDialog("Resend"));
      const texts = ["Resend to", "Dani", "Mike", "Car key", numbered(row)];
      const held = inPanel(texts);

      await refuse(setDetail, code);

      expect(held).toEqual(texts);
      expect(seenSince(texts, "panel")).toEqual([]);
      expect(title()).toBe(NOT_OPEN);
    },
  );

  it.each(REFUSALS)(
    "Given Close the job is open with a typed amount, when the detail is refused (%s), then the typed amount stays and Back doesn't name the job",
    async (code) => {
      const row = await openJob(<Page />, omar());
      await startClose();
      await pick("Cash");
      await fill("Price", "150.25");
      const texts = ["Omar Haddad", numbered(row)];
      const held = words(backLink());

      await refuse(setDetail, code);

      expect(held).toBe(texts.join(" · "));
      expect(title()).toBe("Close the job");
      expect(field("Price")?.value).toBe("150.25");
      expect(seenSince([...texts, "Rekey, 2 locks"], "panel")).toEqual([]);
    },
  );
});

/** The checks lie over the panel, so the whole page is looked at: the list never says these words. */
describe("a check open when the job is refused", () => {
  it.each(REFUSALS)(
    "Given a correction's parts check is open, when the detail is refused (%s), then the check goes",
    async (code) => {
      api.answers.correctJobAmount = () => failed("parts_above_amount_not_confirmed");
      await openCorrection("5");
      await typeInPanel("Reason", "Wrong price");
      await wait(400);
      await press(inDialog("Save correction"));
      const held = checkOf(PARTS);

      await refuse(setDetail, code);

      expect(held).toBeDefined();
      expect(seenSince([PARTS])).toEqual([]);
    },
  );

  it.each(REFUSALS)(
    "Given the Tech busy check is open, when the detail is refused (%s), then the check goes",
    async (code) => {
      api.answers.assignJob = () => failed("tech_busy");
      await openJob(<Page />, kevin());
      await press(assignTo("Dani"));
      const held = words(checkOf(BUSY));

      await refuse(setDetail, code);

      expect(held).toContain("Dani");
      expect(seenSince([BUSY])).toEqual([]);
    },
  );

  it.each(REFUSALS)(
    "Given Cancel this job? is open on a job with a tech, when the detail is refused (%s), then the check goes, with the tech's name",
    async (code) => {
      const told = "Dani is on this job and gets a notice";
      await openJob(<Page />, omar());
      await press(inDialog("Cancel job"));
      const held = words(checkOf(CANCEL));

      await refuse(setDetail, code);

      expect(held).toContain(told);
      expect(seenSince([CANCEL, told])).toEqual([]);
    },
  );

  it.each(REFUSALS)(
    "Given the full size photo is open, when the detail is refused (%s), then it goes",
    async (code) => {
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
      const name = `Rekey, 4 locks · ${numbered(row)}`;
      const caption = "Close photo · Mike Tan";
      const held = words(checkOf(name));

      await refuse(setDetail, code);

      expect(held).toContain(caption);
      expect(checkOf(name)).toBeUndefined();
      expect(seenSince([caption])).toEqual([]);
    },
  );
});

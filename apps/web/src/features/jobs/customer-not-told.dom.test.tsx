// Spec: agent-os/specs/2026-12-26-0012-customer-not-told (B686), "Web: the job panel": the part that says
// the customer got no message, with Text and Call. The whole page with its hooks in happy-dom; the
// API and the signed in person are fakes (test/jobs-page.fake.tsx).
import type { JobDetail, JobsTableRow } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  auth,
  DANI,
  detailsOf,
  dialog,
  job,
  OWNER,
  ok,
  open,
  openButton,
  openFresh,
  page,
  press,
  rowOf,
  section,
  sections,
  setUp,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const PHONE = "+15128702291";
const TITLE = "Kevin doesn't know Dani is on the way";
const kevin = {
  id: "0193b6a0-7c00-7000-8000-0000000000c1",
  name: "Kevin Brooks",
  phone: PHONE,
  address: "88 Elm St",
  notes: null,
};

/** Kevin's job: Dani is on the way. */
const onTheWay = (parts: Partial<JobsTableRow> = {}) =>
  job({ status: "on_the_way", customerName: "Kevin Brooks", techName: "Dani", ...parts });

/** Opens this job's panel; `customerNotTold` is true unless `parts` says else. */
async function openJob(row: JobsTableRow, parts: Partial<JobDetail> = {}) {
  api.table = () => page([row]);
  api.answers.getJobDetail = detailsOf([row], {
    customer: kevin,
    customerNotTold: true,
    ...parts,
  });
  await openFresh(<JobsPage />);
  await press(openButton(rowOf(row.customerName ?? row.jobType.name)));
}

/** A link's name as a screen reader says it. */
const nameOf = (link: Element) => link.getAttribute("aria-label") ?? words(link);
/** The part's Text and Call: what they show, how they are read and where they go. */
const linksOf = (title: string) =>
  [...(section(title)?.querySelectorAll("a") ?? [])].map((link) => {
    const [to, body = ""] = (link.getAttribute("href") ?? "").split("?&body=");
    return { shows: words(link), reads: nameOf(link), to, text: decodeURIComponent(body) };
  });

beforeEach(async () => {
  setUp();
  auth.businesses = { [A]: OWNER };
  api.answers.listMyBusinesses = () =>
    ok({ businesses: [{ id: A, name: "Lock Pros", owner: true, features: [] }] });
  await open(<p />);
});
afterEach(tearDown);

describe("the customer got no message (B686)", () => {
  it('Given `customerNotTold` on a job of Dani\'s, then the panel says "Kevin doesn\'t know Dani is on the way" and "Kevin got no message from us.", with Text and Call', async () => {
    await openJob(onTheWay());

    // First in the panel, as nothing has a banner here.
    expect(sections()[0]).toBe(TITLE);
    expect(words(section(TITLE))).toContain("Kevin got no message from us.");
    expect(linksOf(TITLE).map((link) => link.shows)).toEqual(["Text", "Call"]);
  });

  it('Given Text, then its link is `sms:` with the customer\'s number and "Hi Kevin, this is Lock Pros. Dani is on the way to you."; Call is `tel:`', async () => {
    await openJob(onTheWay());

    const [text, call] = linksOf(TITLE);

    expect(text).toMatchObject({
      to: `sms:${PHONE}`,
      text: "Hi Kevin, this is Lock Pros. Dani is on the way to you.",
    });
    expect(call?.to).toBe(`tel:${PHONE}`);
  });

  it('Given the owner is the job\'s tech, then it says "Tell Kevin you\'re on the way" and the text says "I\'m on the way to you."', async () => {
    auth.userId = DANI;
    await openJob(onTheWay());

    const [text] = linksOf("Tell Kevin you're on the way");

    expect(words(dialog())).toContain("Kevin got no message from us.");
    expect(words(dialog())).not.toContain("doesn't know");
    expect(text?.text).toBe("Hi Kevin, this is Lock Pros. I'm on the way to you.");
  });

  it.each([
    {
      who: "neither",
      row: { customerName: null, techName: null },
      title: "The customer doesn't know the tech is on the way",
      line: "The customer got no message from us.",
      text: "Hi, this is Lock Pros. Your technician is on the way to you.",
    },
    {
      who: "no customer name",
      row: { customerName: null },
      title: "The customer doesn't know Dani is on the way",
      line: "The customer got no message from us.",
      text: "Hi, this is Lock Pros. Dani is on the way to you.",
    },
    {
      who: "no tech name",
      row: { techName: null },
      title: "Kevin doesn't know the tech is on the way",
      line: "Kevin got no message from us.",
      text: "Hi Kevin, this is Lock Pros. Your technician is on the way to you.",
    },
  ])(
    'Given a customer or tech with no name ($who), then the words still read right ("The customer doesn\'t know the tech is on the way", "Your technician is on the way to you.")',
    async ({ row, title, line, text }) => {
      const saved = onTheWay(row);
      await openJob(saved, { customer: { ...kevin, name: saved.customerName } });

      expect(words(section(title))).toContain(line);
      expect(linksOf(title)[0]?.text).toBe(text);
    },
  );

  it.each<[string, Partial<JobDetail>]>([
    ["false", { customerNotTold: false }],
    ["missing", { customerNotTold: undefined } as Partial<JobDetail>],
    ["no customer", { customer: null }],
  ])(
    "Given `customerNotTold` false or missing, or `customer` null, then the part is not there (%s)",
    async (_what, parts) => {
      await openJob(onTheWay(), parts);

      expect(sections()).toContain("Details");
      expect(words(dialog())).not.toMatch(/got no message|doesn't know/);
    },
  );

  it('Given a screen reader, then the links are named "Text Kevin that Dani is on the way" and "Call Kevin", apart from the head\'s Text and Call', async () => {
    await openJob(onTheWay());

    const all = [...(dialog()?.querySelectorAll("a") ?? [])].map(nameOf);

    expect(linksOf(TITLE).map((link) => link.reads)).toEqual([
      "Text Kevin that Dani is on the way",
      "Call Kevin",
    ]);
    expect(all.filter((name) => name === "Text")).toHaveLength(1);
    expect(all.filter((name) => name === "Call")).toHaveLength(1);
  });
});

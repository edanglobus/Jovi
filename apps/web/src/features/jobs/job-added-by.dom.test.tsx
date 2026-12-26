// Spec: agent-os/specs/2026-12-25-1900-owner-sees-added-by (B438), "Owner, web: the job". The whole
// page with its hooks; the API and the signed in person are fakes. Now is 2:10 PM, Dec 22 2026, Chicago.
import type { JobDetail } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  auth,
  detailsOf,
  footerButtons,
  job,
  lines,
  NOW,
  OWNER,
  openButton,
  openFresh,
  page,
  press,
  rowOf,
  section,
  setUp,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const madeBy = (
  toStatus: "accepted" | "new",
  byName: string | null,
  at = NOW,
): Partial<JobDetail> => ({ timeline: [{ fromStatus: null, toStatus, byName, at }] });
const ADDED = madeBy("accepted", "Dani Reyes");
const TODAY = "Dani Reyes · Today, 2:10 PM";

/** Opens Omar's accepted job; gives its Details line by line and its History. */
async function openJob(parts: Partial<JobDetail>) {
  const row = job();
  api.table = () => page([row]);
  api.answers.getJobDetail = detailsOf([row], parts);
  await openFresh(<JobsPage />);
  await press(openButton(rowOf("Omar Haddad")));
  return { details: lines(section("Details")), history: words(section("History")) };
}

beforeEach(() => {
  setUp();
  auth.businesses = { [A]: [...OWNER, "job.create", "job.cancel"] };
});
afterEach(tearDown);

describe("who added the job", () => {
  it('Given an added job, when its panel opens, then Details says "Added by" with "Dani Reyes · Today, 2:10 PM" in the business time zone', async () => {
    const { details } = await openJob(ADDED);

    // Copy all is on the title's line (B789).
    expect(details.slice(0, 4)).toEqual(["Details", "Copy all", "Added by", TODAY]);
  });

  it("Given it was added on another day, then the date shows in place of Today", async () => {
    const { details } = await openJob(madeBy("accepted", "Dani Reyes", "2026-12-19T20:10:00.000Z"));

    expect(details).toContain("Dani Reyes · Dec 19, 2:10 PM");
  });

  it('Given an added job, then History says "Added by Dani Reyes" and not "Created by"', async () => {
    const { history } = await openJob(ADDED);

    expect(history).toContain("Added by Dani Reyes");
    expect(history).not.toContain("Created by");
  });

  it('Given the person who added it has no name now, then Details says "A tech" and History "Added by a tech"', async () => {
    const { details, history } = await openJob(madeBy("accepted", null));

    expect(details).toContain("A tech · Today, 2:10 PM");
    expect(history).toContain("Added by a tech");
  });

  it('Given a job the office made, then there is no "Added by" and History says "Created by"', async () => {
    const added = await openJob(ADDED);
    const office = await openJob(madeBy("new", "Avi Cohen"));

    expect(added.details).toContain("Added by");
    expect(office.details).not.toContain("Added by");
    expect(office.history).toContain("Created by Avi Cohen");
  });

  it('Given the owner has no `customer.view`, then "Added by" still shows', async () => {
    auth.businesses = { [A]: ["job.view_all"] };

    const { details } = await openJob({ ...ADDED, customer: null });

    expect(details).toEqual(expect.arrayContaining(["Added by", TODAY]));
  });

  it("Given an added job that is accepted, then Edit job and Cancel job are there as on any job", async () => {
    await openJob(madeBy("new", "Avi Cohen"));
    const usual = footerButtons();
    const { details } = await openJob(ADDED);

    expect(details).toContain("Added by");
    expect(usual).toEqual(expect.arrayContaining(["Edit job", "Cancel job"]));
    expect(footerButtons()).toEqual(usual);
  });
});

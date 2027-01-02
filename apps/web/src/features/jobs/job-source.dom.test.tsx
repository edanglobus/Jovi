// Spec: agent-os/specs/2027-01-02-1030-source-after-close (B1050): the source while closing a job and after, in the
// panel. The whole Jobs page with its hooks in happy-dom; the API is a fake. In both looks.
import type { JobDetail } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CLOSER, closeAnswers, ME, omar } from "../../../test/close-job.fake";
import {
  A,
  api,
  auth,
  canceledJob,
  detailsOf,
  dialog,
  doneJob,
  failed,
  named,
  ok,
  openButton,
  openFresh,
  page,
  press,
  rowOf,
  sentTo,
  settle,
  setUp,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);
const look = vi.hoisted(() => ({ setting: "on" }));
vi.mock("../../config", () => ({ getConfig: () => ({ EXPO_PUBLIC_NEW_LOOK: look.setting }) }));

const ASK = "Where did they find you?";
const ADD = `Add: ${ASK}`;
const EDIT = `Edit: ${ASK}`;

beforeEach(() => {
  setUp();
  look.setting = "on";
  auth.businesses = { [A]: [...CLOSER, "customer.view"] };
  auth.userId = ME;
  closeAnswers();
  api.answers.setJobSource = () => ok(undefined);
});
afterEach(tearDown);

async function openJob(row: ReturnType<typeof omar>, parts: Partial<JobDetail> = {}) {
  api.table = () => page([row]);
  api.answers.getJobDetail = detailsOf([row], parts);
  const saved = api.answers.setJobSource;
  // The job reads as it was saved.
  api.answers.setJobSource = (input) => {
    const answer = saved?.(input) as ReturnType<typeof ok> | ReturnType<typeof failed>;
    const leadSource = input.body?.leadSource as JobDetail["leadSource"];
    if (answer.ok) api.answers.getJobDetail = detailsOf([row], { ...parts, leadSource });
    return answer;
  };
  await openFresh(<JobsPage />);
  await press(openButton(rowOf(row.customerName ?? row.jobType.name)));
  await settle();
}
/** The top one: the question lies over the panel. */
const top = () => [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].at(-1);
const press1 = async (name: string) => {
  const all = [...document.querySelectorAll<HTMLElement>("button")];
  const found = all.filter((one) => (one.getAttribute("aria-label") ?? words(one)) === name).at(-1);
  expect(found, name).toBeTruthy();
  await press(found);
  await settle();
};
const has = (name: string) => document.querySelector(`button[aria-label="${name}"]`) !== null;
const pick = async (name: string) => {
  const chips = [...document.querySelectorAll<HTMLElement>('[role="radio"]')];
  await press(chips.find((one) => words(one.closest("label") ?? one).includes(name)));
  await settle();
};
const sent = () => sentTo("setJobSource").map(({ input }) => input);
const said = (source: string | null) => ({ businessId: A, leadSource: source });

describe.each(["on", "off"])("new look %s", (setting) => {
  beforeEach(() => {
    look.setting = setting;
  });

  it("Given a tech's job in the close form, when a source is picked, then it is saved at once and the row says it", async () => {
    const row = omar();
    await openJob(row);
    await press1("Close the job");
    await press1(ADD);
    await pick("Google");
    expect(sent()).toEqual([
      expect.objectContaining({ params: { jobId: row.id }, body: said("google") }),
    ]);
    expect(words(top())).toContain(`${ASK} Google`);
  });

  it("Given a done job, when the owner adds a source, then it is saved and shows", async () => {
    await openJob(doneJob(), { status: "done", leadSource: null });
    expect(words(dialog())).toContain("Found you on Not filled in");
    await press1(ADD);
    await pick("Yelp");
    expect(sent().map(({ body }) => body)).toEqual([said("yelp")]);
    expect(words(dialog())).toContain("Found you on Yelp");
  });

  it("Given a canceled job with a source and a save that fails, then it says so and keeps what was there", async () => {
    api.answers.setJobSource = () => failed("service_unavailable");
    await openJob(canceledJob(), { status: "canceled", leadSource: "google" });
    await press1(EDIT);
    await pick("Yelp");
    expect(words(dialog())).toContain("Found you on Google");
    expect(words(dialog())).toContain("Not saved. Try again.");
  });

  it("Given someone who doesn't close jobs, then a source has no button", async () => {
    auth.businesses = { [A]: ["job.view_all", "customer.view"] };
    await openJob(doneJob(), { status: "done", leadSource: "google" });
    expect(words(dialog())).toContain("Found you on Google");
    expect(has(EDIT)).toBe(false);
  });
});

it("Given the one question, when a source is picked, then it is saved and the answer still closes the job without it", async () => {
  await openJob(omar({ techId: ME, techName: "Sam Carter" }));
  await press1("Close the job");
  await press1(ADD);
  await pick("Referral");
  expect(sent().map(({ body }) => body)).toEqual([said("referral")]);
  const question = document.querySelector('[role="dialog"]:not([data-drawer])') as HTMLElement;
  await press(named(question, "Cash"));
  await settle();
  expect(sentTo("closeJob")).toHaveLength(1);
  expect(sentTo("closeJob")[0]?.input.body).not.toHaveProperty("leadSource");
});

it("Given an open job's page, then its source is changed in Edit job, as before", async () => {
  await openJob(omar(), { leadSource: "google" });
  expect(words(dialog())).toContain("Found you on Google");
  expect(has(EDIT)).toBe(false);
});

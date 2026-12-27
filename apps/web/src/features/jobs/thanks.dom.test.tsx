// Spec: agent-os/specs/2026-12-27-1520-nice-work (B867): the owner's side in a done job's panel. The whole
// page with its hooks in happy-dom; the API is a fake.
import type { JobThanks } from "@jovi/shared";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CLOSER, closeAnswers, field, fill, openJob, panel } from "../../../test/close-job.fake";
import {
  A,
  api,
  auth,
  button,
  doneJob,
  failed,
  ok,
  open,
  press,
  sections,
  sentTo,
  settle,
  setUp,
  tearDown,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

beforeEach(async () => {
  setUp();
  auth.businesses = { [A]: [...CLOSER, "customer.view"] };
  closeAnswers();
  api.answers.giveThanks = () => ok(undefined);
  await open(<p />);
});
afterEach(tearDown);

const withThanks = (thanks: JobThanks | null) =>
  openJob(<JobsPage />, doneJob(), { status: "done", techName: "Mike Davis", thanks });
const bodies = () => sentTo("giveThanks").map(({ input }) => input.body);

it("Given a done job, when Nice work is pressed, then it is sent and the panel says what was said", async () => {
  await withThanks({ jobsDone: null, sent: null });
  expect(sections()).toContain("Say something to Mike");

  await press(button("Nice work"));
  await settle();

  expect(bodies()).toEqual([{ businessId: A }]);
  expect(sections()).toContain("You told Mike");
  expect(panel()).toContain("“Nice work”");
  expect(panel()).toContain("Mike hasn't read it yet");
});

it("Given the 100th job and own words, then the panel says so and the words go trimmed", async () => {
  await withThanks({ jobsDone: 100, sent: null });
  expect(sections()).toContain("That was Mike's 100th job on Servlex");

  await press(button("Write to Mike"));
  expect(field("Your words to Mike")?.maxLength).toBe(300);
  await fill("Your words to Mike", " Thank you, Mike. ");
  await press(button("Send"));
  await settle();

  expect(bodies()).toEqual([{ businessId: A, text: "Thank you, Mike." }]);
  expect(panel()).toContain("“Thank you, Mike.”");
});

it("Given it fails, then the buttons stay and it says so", async () => {
  api.answers.giveThanks = () => failed("service_unavailable");
  await withThanks({ jobsDone: null, sent: null });

  await press(button("Nice work"));
  await settle();

  expect(panel()).toContain("It didn't go out.");
  expect(button("Nice work")).toBeTruthy();
});

it("Given nothing can be sent, then the panel has no such part", async () => {
  await withThanks(null);

  expect(sections()).not.toContain("Say something to Mike");
});

// Spec: agent-os/specs/2026-12-26-1500-job-panel-refused (B733): a job opened from a customer or a tech whose
// detail is refused. The pages in the shell on the app's query client; the API is a fake
// (test/people-api.fake.ts). Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  OnAppClient,
  REFUSALS,
  refuse,
  seenSince,
  startAppClient,
} from "../../../test/after-refusal.fake";
import { api, inDialog } from "../../../test/jobs-page.fake";
import {
  numbered,
  openPage,
  panelText,
  pressJob,
  pressRow,
  sarahJob,
  setUp,
  tearDown,
  title,
  world,
} from "../../../test/people-panel.fake";

vi.mock("../../api", async () => (await import("../../../test/people-api.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/people-api.fake")).fakeAuth);

const FACTS = ["Lockout", numbered(1042), "Done", "10:30 AM", "$185.00"];

beforeEach(() => {
  setUp();
  world.jobs = [sarahJob()];
  startAppClient();
});
afterEach(tearDown);

// Back names the person it was opened from, so that name stays: only the other one is the job's.
describe.each([
  ["a customer", "/customers", "Sarah Miller", "Jobs", "Dani Reyes"],
  ["a tech", "/team", "Dani Reyes", "Today", "Sarah Miller"],
])("a job open from %s", (_from, url, person, part, other) => {
  it.each(REFUSALS)(
    "Given a job open from them, when its detail is refused (%s), then the panel says the same and nothing of the job",
    async (code) => {
      const facts = [...FACTS, other];
      await openPage(url, (page) => <OnAppClient>{page}</OnAppClient>);
      await pressRow(person);
      await pressJob(part, numbered(1042));
      const held = facts.filter((text) => panelText().includes(text));

      await refuse((answer) => {
        api.answers.getJobDetail = answer;
      }, code);

      expect(held).toEqual(facts);
      expect(seenSince(facts, "panel")).toEqual([]);
      expect(title()).toBe("This job didn't open");
      expect(inDialog("Try again")).toBeDefined();
    },
  );
});

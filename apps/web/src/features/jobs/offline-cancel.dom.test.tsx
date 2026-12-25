// Spec: agent-os/specs/2026-12-25-1831-time-limit-and-offline (B604): a write pressed offline. The whole
// Jobs page on the app's query client (test/after-refusal.fake.tsx) in happy-dom; the API and the signed
// in person are fakes (test/jobs-page.fake.tsx).
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { OnAppClient, startAppClient } from "../../../test/after-refusal.fake";
import { CLOSER, closeAnswers, omar, openJob } from "../../../test/close-job.fake";
import {
  A,
  api,
  auth,
  failed,
  inDialog,
  press,
  sentTo,
  setUp,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { cancelCheck, inCheck, typeReason } from "../../../test/late-refusals.fake";
import { setOnline } from "../../../test/mark-paid.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const Page = () => (
  <OnAppClient>
    <JobsPage />
  </OnAppClient>
);

beforeEach(() => {
  setUp();
  auth.businesses = { [A]: CLOSER };
  closeAnswers();
  startAppClient();
});
afterEach(() => {
  setOnline(true);
  tearDown();
});

it("Given no connection, when Cancel job is confirmed on the page's own client, then the check says why and its button is on again", async () => {
  api.answers.cancelJob = () => failed("service_unavailable");
  await openJob(<Page />, omar());
  await press(inDialog("Cancel job"));
  await typeReason("Moved away");
  setOnline(false);

  await press(inCheck("Cancel job"));

  expect(sentTo("cancelJob")).toHaveLength(1);
  expect(words(cancelCheck())).toContain(
    "We can't tell if it was canceled. Check your connection and try again.",
  );
  expect(words(cancelCheck())).not.toContain("Couldn't cancel");
  expect(inCheck("Cancel job")?.disabled).toBe(false);
  expect(inCheck("Try again")?.disabled).toBe(false);
});

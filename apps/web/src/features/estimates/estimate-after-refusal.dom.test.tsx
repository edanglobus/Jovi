// Spec: agent-os/specs/2026-12-24-1100-web-no-business (B566): the estimate's page after a refusal. Guards:
// they hold today. The page on the app's query client, every draw looked at
// (test/after-refusal.fake.tsx), on the fakes of test/estimate-page.fake.tsx.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  askInto500,
  OnAppClient,
  REFUSALS,
  refusal,
  refuse,
  seenSince,
  startAppClient,
} from "../../../test/after-refusal.fake";
import {
  button,
  estimate,
  open,
  press,
  sentTo,
  server,
  setUp,
  shown,
  tearDown,
  type,
} from "../../../test/estimate-page.fake";
import { EstimatePage } from ".";

vi.mock("../../api", async () => (await import("../../../test/estimate-page.fake")).fakeApi);
vi.mock(
  "../auth/hooks/use-session",
  async () => (await import("../../../test/estimate-session.fake")).fakeSession,
);

const Page = () => (
  <OnAppClient>
    <EstimatePage />
  </OnAppClient>
);
const HELD = ["Sarah Miller", "E-1007", "$469.81"];
const setReads = (answer: () => unknown) => {
  server.answers.getJobEstimate = answer;
  server.answers.getJobDetail = answer;
};

beforeEach(async () => {
  setUp();
  startAppClient();
  server.estimates = [estimate()];
  await open(Page);
});
afterEach(tearDown);

it.each(REFUSALS)(
  "Given an estimate's page is refused (%s), when the next read gets a 500, then no customer or amount shows (guard)",
  async (code) => {
    const held = HELD.filter((text) => shown().includes(text));

    await refuse(setReads, code);
    await askInto500(setReads);

    expect(held).toEqual(HELD);
    expect(seenSince(HELD)).toEqual([]);
  },
);

it("Given an estimate's action gets `no_business`, then it leaves the page, and reads again (guard)", async () => {
  const held = shown().includes("E-1007");
  // The person's access is gone, so the reads after it are refused too.
  server.answers.editEstimate = () => {
    setReads(() => refusal("no_business"));
    return refusal("no_business");
  };
  await type("note", "x");
  const before = sentTo("getJobDetail").length;

  await press(button("Save draft"));

  expect(held).toBe(true);
  expect(sentTo("editEstimate")).toHaveLength(1);
  expect(sentTo("getJobDetail").length).toBeGreaterThan(before);
  expect(shown()).toContain("This job isn't available");
  for (const text of HELD) expect(shown()).not.toContain(text);
});

// Setup step 6 (B857): bring in old jobs, or skip it. Real router, gate and session; how to find things
// on the page is in test/setup-pages.fake.tsx. Spec: agent-os/specs/2026-12-27-0930-import-past-jobs.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  A,
  atPath,
  atReady,
  button,
  hasBusiness,
  OWNER,
  open,
  pictureTypes,
  press,
  setUp,
  shows,
  tearDown,
  writes,
} from "../../../test/setup-pages.fake";
// First load is slow: here, not in the first test's time (B362).
import "../../router";

vi.setConfig({ testTimeout: 20_000 });

const STEP = `/setup/import?businessId=${A}`;
const canImport = () => hasBusiness(A, {}, pictureTypes(), [...OWNER, "import.run"]);

beforeEach(setUp);
afterEach(tearDown);

it("Given an owner at the last step, when they skip it, then setup is done and nothing was saved", async () => {
  canImport();
  const page = await open(STEP);
  await shows("Step 6 of 6");
  await shows("Bring in your old jobs");

  await press("Skip for now");

  await atReady(page);
  expect(writes()).toEqual([]);
});

it("Given they press Import a file, then the import page opens for this business, and knows it came from setup", async () => {
  canImport();
  const page = await open(STEP);
  await shows("Bring in your old jobs");

  await press("Import a file");

  await atPath(page, "/jobs/import");
  expect(page.search()).toEqual({ businessId: A, from: "setup" });
  await shows("Drop your file here");
});

it("Given Back, then the invite step shows", async () => {
  canImport();
  const page = await open(STEP);
  await shows("Bring in your old jobs");

  await press("Back");

  await atPath(page, "/setup/invite");
});

it("Given someone who may not import, then the step is passed over", async () => {
  hasBusiness(A);

  const page = await open(STEP);

  await atReady(page);
  expect(button("Import a file")).toBeUndefined();
});

// Spec: agent-os/specs/2026-12-26-1130-refusal-forgets-customer (B700): the job type panel of Settings after
// a refused read, on the page's own query client. Assumed markup: test/settings-page.fake.tsx and
// test/job-types.fake.tsx.
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  openButton,
  panel,
  panelSays,
  panelTitle,
  rowOf,
  rows,
  values,
} from "../../../test/job-types.fake";
import {
  A,
  failed,
  open,
  press,
  settle,
  setUp,
  shown,
  tearDown,
  world,
} from "../../../test/settings-page.fake";
import { createQueryClient } from "../../query-client";
import * as pages from ".";

vi.mock("../../api", async () => (await import("../../../test/settings-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/settings-page.fake")).fakeAuth);
vi.mock("../../config", async () => (await import("../../../test/settings-page.fake")).fakeConfig);

const REFUSALS = [
  ["not_found", 404],
  ["permission_denied", 403],
  ["no_business", 403],
] as const;
const HEATER = "Water heater";
const TYPED = [HEATER, "120", "250", "25"];

/** The water heater's panel, with its own share of 25%. */
async function openHeater() {
  const heater = world.jobTypes[A]?.[0];
  if (heater) world.shares[heater.id] = 25;
  const client = await open(pages, "/settings/job-types", createQueryClient());
  await press(openButton(HEATER));
  return async () => {
    await act(async () => void client.invalidateQueries());
    await settle();
  };
}

beforeEach(setUp);
afterEach(tearDown);

describe("Job types after a refusal", () => {
  it.each(REFUSALS)(
    "Given a job type's panel is open, when the list is refused (%s), then the panel closes, and stays closed when the list is back",
    async (code, status) => {
      const askAgain = await openHeater();
      const held = values();
      world.failing.listJobTypes = failed(code, status);

      await askAgain();
      const refused = shown();
      delete world.failing.listJobTypes;
      await askAgain();

      expect(held).toEqual(TYPED);
      expect(refused).not.toContain(HEATER);
      expect(rows()).toHaveLength(3);
      expect(rowOf(HEATER)).toBeDefined();
      expect(panel()).toBeNull();
    },
  );

  it.each(REFUSALS)(
    "Given a job type's panel with its own share, when only the shares are refused (%s), then the panel stays and its percent goes, and it shows again once read",
    async (code, status) => {
      const askAgain = await openHeater();
      const held = values();
      world.failing.listJobTypePercents = failed(code, status);

      await askAgain();
      const refused = { title: panelTitle(), typed: values(), says: panelSays() };
      delete world.failing.listJobTypePercents;
      await askAgain();

      expect(held).toEqual(TYPED);
      expect(refused.title).toBe(HEATER);
      expect(refused.typed).toEqual(TYPED.slice(0, 3));
      expect(refused.says).toContain("Try again");
      expect(values()).toEqual(TYPED);
    },
  );
});

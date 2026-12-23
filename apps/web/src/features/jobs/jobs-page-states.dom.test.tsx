// Spec: agent-os/specs/2026-12-15-0030-web-jobs-table (States, Permissions) and
// agent-os/specs/2026-12-15-1710-job-number-screens (drawer title). Moved from jobs-page.test.tsx
// for B345: the v4 table reads the window's width, so it can't render in node. The table's own
// lines there are now in jobs-table.dom.test.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  api,
  dialog,
  doneJob,
  failed,
  host,
  never,
  open,
  openFresh,
  page,
  press,
  readAgain,
  rowOf,
  rows,
  setUp,
  shown,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";
import { jobsState } from "./jobs";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const stateOf = (parts: { errorCode: string | null; online?: boolean }) =>
  jobsState({ isPending: false, hasData: true, isEmpty: false, online: true, ...parts });

/** A held list with James Carter's job, then a reload that fails with this code. */
async function failReload(code: string) {
  api.table = () => page([doneJob()]);
  await openFresh(<JobsPage />);
  const held = shown().includes("James Carter");
  api.table = () => failed(code);
  await readAgain();
  return held;
}

beforeEach(setUp);
afterEach(tearDown);

describe("jobs page states", () => {
  it('Given the list is loading with nothing held, when the page shows, then "Loading jobs list…" and skeleton rows show', async () => {
    api.table = never;

    await open(<JobsPage />);

    expect(shown()).toContain("Loading jobs list…");
    expect(host.querySelectorAll("[data-skeleton]").length).toBeGreaterThanOrEqual(3);
  });

  it("Given a list was held, when the browser is offline or the API answers `service_unavailable`, then the offline banner shows above the held list", async () => {
    const held = await failReload("service_unavailable");

    const text = shown();

    expect(stateOf({ errorCode: null, online: false })).toBe("offline");
    expect(stateOf({ errorCode: "service_unavailable" })).toBe("offline");
    expect(held).toBe(true);
    expect(text.indexOf("You're offline")).toBeGreaterThan(-1);
    expect(text.indexOf("James Carter")).toBeGreaterThan(text.indexOf("You're offline"));
  });

  it('Given a list was held, when a reload fails with another code while online, then a "Couldn\'t refresh" banner shows above the held list', async () => {
    const held = await failReload("internal");

    const text = shown();

    expect(stateOf({ errorCode: "internal" })).toBe("stale");
    expect(held).toBe(true);
    expect(text.indexOf("Couldn't refresh")).toBeGreaterThan(-1);
    expect(text.indexOf("James Carter")).toBeGreaterThan(text.indexOf("Couldn't refresh"));
  });
});

describe("jobs page permissions", () => {
  it("Given the search answers 403 or 404, when the page shows, then the held list no longer shows and the error state shows", async () => {
    for (const code of ["permission_denied", "not_found"]) {
      const held = await failReload(code);

      expect(stateOf({ errorCode: code })).toBe("error");
      expect(held).toBe(true);
      expect(shown()).toContain("Jobs couldn't load");
      expect(shown()).not.toContain("James Carter");
      expect(rows()).toEqual([]);
    }
  });
});

describe("jobs page job number", () => {
  // B374: the panel's title is the customer; the type and the number moved into its head.
  it('Given job 1043 of type "Water heater repair", when its panel opens, then the title is the customer and the head shows the type and the number', async () => {
    const heater = { number: 1043, jobType: { name: "Water heater repair", icon: "wrench" } };
    api.table = () => page([doneJob(heater)]);
    await open(<JobsPage />);

    await press(rowOf("Water heater repair"));

    expect(words(dialog()?.querySelector("h2"))).toBe("James Carter");
    expect(words(dialog())).toContain("Water heater repair");
    // Built, never written, so the raw color check skips it.
    expect(words(dialog())).toContain(`#${1043}`);
  });
});

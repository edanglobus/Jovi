// Spec: agent-os/specs/2026-12-23-1646-phone-jobs-v4 (B505), "Shared parts". The table's own tests
// stay unchanged; this one says its page and group rules are the ones the phone uses.
import { readFileSync } from "node:fs";
import type { JobsTablePage, JobsTableRow } from "@jovi/shared";
import * as shared from "@jovi/shared";
import { expect, it, vi } from "vitest";
import { bandsOf, whenText } from "./table";

vi.mock("@jovi/shared", async (load) => {
  const real = await load<Record<string, unknown>>();
  const watched = (name: string) => {
    const rule = real[name];
    if (typeof rule !== "function") return {};
    return { [name]: vi.fn(rule as (...args: unknown[]) => unknown) };
  };
  return { ...real, ...watched("jobsGroupKind"), ...watched("jobsDayText") };
});

const page: JobsTablePage = {
  items: [],
  nextCursor: null,
  timeZone: "America/Chicago",
  today: "2026-12-23",
  groups: [
    { day: "2026-12-23", jobs: 1, totalCents: 0 },
    { day: "2026-12-26", jobs: 2, totalCents: 0 },
  ],
  totals: { jobs: 3, totalCents: 0, paidCents: 0, unpaidCents: 0, stillToDoCents: 0 },
  needsYouJobs: 0,
  allJobs: 3,
};

it("Given the web's Jobs table, then it uses the shared page and group rules", () => {
  const code = readFileSync(new URL("./table.ts", import.meta.url), "utf8");

  const titles = bandsOf(page, page.today).map((band) => band.title);

  expect(titles).toEqual(["Today", "Sat, Dec 26"]);
  expect(vi.isMockFunction(shared.jobsGroupKind), "shared has jobsGroupKind").toBe(true);
  expect(shared.jobsGroupKind).toHaveBeenCalled();
  expect(shared.jobsDayText).toHaveBeenCalled();
  expect(shared.onePage, "shared has onePage").toBeTypeOf("function");
  expect(code, "no second copy").not.toMatch(/function onePage\b/);
});

// Spec: agent-os/specs/2026-12-25-2100-closed-early-near-addresses (B627)
it("Given a job done before its planned day, then When says the day it was planned for", () => {
  const early = {
    status: "done",
    day: "2026-12-24",
    start: "2026-12-24T22:00:00.000Z",
    plannedStart: "2026-12-27T16:00:00.000Z",
    needsYou: null,
    lateSince: null,
  } as unknown as JobsTableRow;

  const when = whenText(early, "America/Chicago", new Date("2026-12-25T18:00:00.000Z"));

  expect(when.cell).toEqual({ top: "4:00 PM", bottom: "Originally Dec 27" });
  expect(when.short).toBe("4:00 PM · Thu, Dec 24 · Originally Dec 27");
});

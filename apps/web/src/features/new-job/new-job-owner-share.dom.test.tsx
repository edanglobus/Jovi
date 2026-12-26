// Spec: agent-os/specs/2026-12-26-1505-owner-no-split-rest (B710), "Web: New job" and Permissions: the line
// under the price when Create gives the job to an owner. The whole panel with its hooks; the API is a fake.
// Markup assumed: see test/new-job.fake.ts.
import type { TeamMember } from "@jovi/shared";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { board } from "../../../test/board.fake";
import {
  A,
  api,
  asked,
  B,
  DANI,
  failed,
  ME,
  never,
  OWNER,
  ok,
  open,
  openMore,
  pick,
  setUp,
  tearDown,
  tech,
  text,
} from "../../../test/new-job.fake";
import { loadNewJob } from "./index";

vi.mock("../../api", async () => (await import("../../../test/new-job-api.fake")).apiModule);
vi.mock("../auth", async () => (await import("../../../test/new-job-api.fake")).authModule);

/** Olive is the one who is logged in; Oscar is another owner. */
const OLIVE = ME;
const OSCAR = "0193b6a0-7c00-7000-8000-0000000000a6";
const MANAGES = [...OWNER, "team.manage"];
const NO_SPLIT = "No split, the owner does it";
const TODAY = "Tech share 35% (business default)";

const member = (userId: string, name: string, roleKey: "owner" | "technician"): TeamMember => ({
  userId,
  name,
  phone: null,
  roleKey,
  roleName: roleKey === "owner" ? "Owner" : "Technician",
  manages: roleKey === "owner",
  takesJobs: true,
  active: true,
  techPercent: null,
  percentInUse: 35,
  openJobs: 0,
  loginEmail: null,
  notes: null,
});
const team = (oliveIs: "owner" | "technician" = "owner") =>
  ok({
    members: [
      member(OLIVE, "Olive", oliveIs),
      member(OSCAR, "Oscar Owner", "owner"),
      member(DANI, "Dani Reyes", "technician"),
    ],
  });

type Pick = "Me" | "Oscar Owner" | "Dani Reyes";
async function give(to: Pick) {
  if (to === "Me") return pick("who", "Me");
  await pick("who", "One tech");
  await pick("who", to);
}
/** New job with the price part open. */
async function openForm(businesses: Record<string, readonly string[]> = { [A]: MANAGES }) {
  await open(businesses);
  await openMore();
}
/** The line under the price: today's, the owner's, or none. */
const line = () => {
  const lines = [NO_SPLIT, TODAY].filter((one) => text().includes(one));
  return lines.length === 0 && /no split|tech share/i.test(text()) ? text() : lines;
};

beforeAll(loadNewJob);
beforeEach(() => {
  setUp();
  api.answers.listMembers = () => team();
  api.answers.getBoard = () =>
    ok(board({ techs: [tech(DANI, "Dani Reyes"), tech(OSCAR, "Oscar Owner")] }));
});
afterEach(tearDown);

describe("the line under the price", () => {
  it.each(["Me", "Oscar Owner"] as const)(
    'Given Olive picks "Me", or picks another owner (%s), then the line reads "No split, the owner does it" and no percent',
    async (owner) => {
      await openForm();

      await give(owner);

      expect(line()).toEqual([NO_SPLIT]);
      expect(text()).not.toContain("35%");
    },
  );

  it('Given Dani is picked, then "Tech share 35% (business default)" as today', async () => {
    await openForm();

    await give("Dani Reyes");

    expect(line()).toEqual([TODAY]);
  });

  it('Given a person who takes the job is not an owner, then "Tech share 35% (business default)" as today', async () => {
    api.answers.listMembers = () => team("technician");
    await openForm();

    await give("Me");

    expect(line()).toEqual([TODAY]);
  });

  it.each([
    ["Me", "All free techs"],
    ["Me", "Decide later"],
    ["Oscar Owner", "All free techs"],
    ["Oscar Owner", "Decide later"],
  ] as const)(
    "Given %s was picked, when Olive goes back to %s, then today's line is back and the team is not asked for it",
    async (owner, choice) => {
      await openForm();
      await give(owner);
      const before = line();
      const reads = asked("listMembers").length;

      await pick("who", choice);

      expect(before).toEqual([NO_SPLIT]);
      expect(line()).toEqual([TODAY]);
      expect(asked("listMembers")).toHaveLength(reads);
    },
  );

  it.each(["All free techs", "Decide later", "One tech"])(
    "Given nobody is picked yet (%s), then the line is today's and the team is not asked",
    async (choice) => {
      await openForm();

      await pick("who", choice);

      expect(line()).toEqual([TODAY]);
      expect(asked("listMembers")).toEqual([]);
    },
  );

  it("Given the team is still being read, then there is no line", async () => {
    api.answers.listMembers = never;
    await openForm();

    await give("Me");

    expect(line()).toEqual([]);
  });

  it("Given the team read fails, then the line is as today", async () => {
    api.answers.listMembers = () => failed("internal_error");
    await openForm();

    await give("Me");

    expect(line()).toEqual([TODAY]);
  });
});

describe("permissions", () => {
  it("Given New job without `team.manage`, then there is no share line and the team is not asked", async () => {
    await openForm({ [A]: OWNER });

    await give("Me");

    expect(line()).toEqual([]);
    expect(asked("listMembers")).toEqual([]);
  });

  it("Given Olive owns business A and is a tech in B, when B's New job shows her, then the percent shows as any tech's", async () => {
    api.answers.listMembers = ({ query }) => team(query?.businessId === A ? "owner" : "technician");
    await openForm({ [B]: MANAGES });

    await give("Me");

    expect(asked("listMembers").map(({ input }) => input.query?.businessId)).toEqual([B]);
    expect(line()).toEqual([TODAY]);
  });
});

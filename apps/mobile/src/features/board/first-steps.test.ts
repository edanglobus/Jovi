// Spec: agent-os/specs/2026-12-28-1400-servlex-look, "Empty, first day and error pages on the phone" (B937).
import { allGetStartedStepKeys, type GetStartedStepKey, getStartedStepKeys } from "@jovi/shared";
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leave, open, seen, settle, start } from "../../../test/screen.fake";
import { FirstSteps } from "./components/FirstSteps";
import { getStartedView, openedStep } from "./get-started";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("../brand", () => ({ Mascot: () => "Bax" }));

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const OWNER = ["business.manage", "team.manage", "job.create", "job.view_all", "balance.view_all"];

const cardOf = (
  done: readonly GetStartedStepKey[],
  keys: readonly GetStartedStepKey[] = getStartedStepKeys,
) => {
  const steps = keys.map((key) => ({ key, done: done.includes(key) }));
  const data = { steps, doneCount: done.length, allDone: false, hidden: false, show: true };
  const card = getStartedView({ data, errorCode: null }, A, { [A]: OWNER } as never);
  if (!card) throw new Error("no card");
  return card;
};
const show = (parts: Partial<Parameters<typeof FirstSteps>[0]> = {}) =>
  open(() =>
    jsx(FirstSteps, {
      card: cardOf(["job_types_and_split", "invite_tech", "create_job"]),
      welcome: { name: "Sam" },
      failed: null,
      onHide: () => undefined,
      onOpenStep: () => undefined,
      ...parts,
    }),
  );

beforeEach(() => start("2026-12-28T16:00:00.000Z"));
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("the first steps", () => {
  // Spec: agent-os/specs/2027-01-01-2030-qa-new-look (B993)
  it("Given Check your job types is pressed, then the API hears it was checked, so the step is done with nothing changed", async () => {
    const opened: string[] = [];
    const call = vi.fn(async () => ({ ok: true }));
    const page = await show({ card: cardOf([]), onOpenStep: (key) => opened.push(key) });

    await page.press("Check");
    await openedStep({ call } as never, A, "job_types_and_split");
    await openedStep({ call } as never, A, "invite_tech");

    expect(opened).toEqual(["job_types_and_split"]);
    expect(seen.router.push).toHaveBeenCalledWith(`/job-types/${A}`);
    expect(call).toHaveBeenCalledOnce();
    expect(call).toHaveBeenCalledWith(expect.objectContaining({ id: "confirmGetStartedSetup" }), {
      body: { businessId: A },
    });
  });

  // Spec: agent-os/specs/2027-01-01-2230-first-steps-address
  it("Given the business has no address, then its step says why and opens the address page", async () => {
    const page = await show({
      card: cardOf(["job_types_and_split", "invite_tech", "create_job"], allGetStartedStepKeys),
    });

    expect(page.text()).toContain("Customer emails are sent only with it");
    await page.press("Add");
    expect(seen.router.push).toHaveBeenLastCalledWith(`/business/${A}/address`);
  });

  it("Given two are left, then the blue card counts them and Bax welcomes the owner by name", async () => {
    const page = await show();
    expect(page.parts("DayCard")).toMatchObject([
      {
        title: "You're almost ready",
        line: "2 small things left",
        progress: { done: 3, all: 5, label: "3 of 5 done" },
      },
    ]);
    expect(page.words()).toEqual(expect.arrayContaining(["Welcome, Sam", "Bax"]));
    expect(page.text()).toContain("Do these 2 things");
  });

  it("Given an open step is pressed, then it opens; a done one is read as done and opens nothing", async () => {
    const page = await show({ card: cardOf(["job_types_and_split"]) });
    await page.press("Invite");
    expect(seen.router.push).toHaveBeenLastCalledWith(`/team/invite/${A}`);
    await page.press("Add");
    expect(seen.router.push).toHaveBeenLastCalledWith(`/new-job?businessId=${A}`);
    expect(page.canPress("Check")).toBe(false);
    expect(
      page
        .all()
        .some(({ props }) => props["aria-label"] === "Check your job types and split, done"),
    ).toBe(true);
  });

  it("Given no job was added yet, then it says that old jobs come in from the computer; later it doesn't", async () => {
    expect((await show({ card: cardOf([]) })).text()).toContain("Have old jobs in Excel?");
    await leave();
    expect((await show()).text()).not.toContain("Excel");
  });

  // Spec: agent-os/specs/2027-01-02-0800-built-app-review (B1015)
  it("Given a day that has jobs, then the steps are one line that opens the next one", async () => {
    const onOpenStep = vi.fn();
    const page = await show({ welcome: null, onOpenStep });

    expect(page.parts("ListRow")).toMatchObject([
      { title: "First steps, 3 of 5 done", line: "Next: close your first job" },
    ]);
    expect(page.parts("DayCard")).toEqual([]);
    await page.press("Open");
    expect(onOpenStep).toHaveBeenCalledWith("close_job");
    expect(seen.router.push).toHaveBeenLastCalledWith("/jobs");
  });

  it("Given the line's words are pressed, then all the steps show, with Hide", async () => {
    const onHide = vi.fn();
    const page = await show({ welcome: null, onHide });
    const [line] = page.parts("ListRow") as { onPress: () => void }[];
    line?.onPress();
    await settle();

    expect(page.parts("ListRow")).toHaveLength(5);
    expect(page.words()).not.toContain("Bax");
    await page.press("Hide");
    expect(onHide).toHaveBeenCalledOnce();
  });
});

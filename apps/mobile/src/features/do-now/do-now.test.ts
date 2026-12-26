// Spec: agent-os/specs/2026-12-26-1930-today-shows-waiting-jobs (B764): the dialog of a later job,
// on the stand-in screen over a fake API.
import { QueryClient } from "@tanstack/react-query";
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
  leave,
  open,
  type Page,
  seen,
  settle,
  start,
} from "../../../test/screen.fake";
import { DoNowDialog } from "./components/DoNow";
import type { NowJob } from "./now-job";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());

const B = "0193b6a0-7c00-7000-8000-00000000000a";
const CARLOS = "0193b6a0-7c00-7000-8000-0000000000a1";
const JOB: NowJob = {
  businessId: B,
  id: "0193b6a0-7c00-7000-8000-0000000000c1",
  title: "Kevin Brooks, Car key",
  tech: { id: CARLOS, name: "Carlos" },
  planned: "Tue, Dec 29, 3:00 PM",
};

async function openRow(answer: () => unknown = () => good({ techNotified: true }), job = JOB) {
  const answers = { now: answer };
  const api = fakeRoutes({ doJobNow: () => answers.now() });
  const close = vi.fn();
  const page = await open(() =>
    close.mock.calls.length > 0 ? null : jsx(DoNowDialog, { job, onClose: close }),
  );
  const reads = vi.spyOn(QueryClient.prototype, "invalidateQueries");
  const readAgain = () => reads.mock.calls.length;
  return { page, answers, readAgain, sent: () => api.asked("doJobNow") as { body: object }[] };
}

/** The dialog's main button. */
async function pressMain(page: Page) {
  const { main } = page.parts("Dialog")[0] as { main: { onPress: () => void } };
  main.onPress();
  await settle();
}

beforeEach(async () => {
  await start("2026-12-22T15:41:00.000Z");
});
afterEach(async () => {
  await leave();
  vi.restoreAllMocks();
});

describe("Do it now", () => {
  it("Given Do it now is pressed, then the dialog names the planned day and time and that Carlos will be told, and nothing is sent yet; Keep the time sends nothing", async () => {
    const { page, sent } = await openRow();

    expect(page.words()).toContain("Do this job now?");
    expect(page.words()).toContain("It is planned for Tue, Dec 29, 3:00 PM. Carlos will be told.");
    await page.press("Keep the time");

    expect(page.words()).not.toContain("Do this job now?");
    expect(sent()).toHaveLength(0);
  });

  it("Given the person's own job, then nobody is told and their own id is sent", async () => {
    const { page, sent } = await openRow(undefined, { ...JOB, tech: null });

    expect(page.words()).toContain("It is planned for Tue, Dec 29, 3:00 PM.");
    await pressMain(page);

    expect(sent()).toEqual([
      {
        params: { jobId: JOB.id },
        body: { businessId: B, techId: seen.userId, allowOverlap: false },
      },
    ]);
    expect(page.words()).not.toContain("Do this job now?");
  });

  it("Given the person's own job and `tech_busy`, then the dialog says you have another job now", async () => {
    const { page } = await openRow(() => bad("tech_busy", 409), { ...JOB, tech: null });

    await pressMain(page);

    expect(page.words()).toContain("You have another job now");
  });

  it("Given it worked, then every list of jobs is read again and the dialog closes", async () => {
    const { page, readAgain } = await openRow();
    expect(readAgain()).toBe(0);

    await pressMain(page);

    expect(readAgain()).toBe(1);
    expect(page.words()).not.toContain("Do this job now?");
  });

  it("Given `tech_busy`, then the dialog says Carlos has another job now, and Do it anyway sends it with `allowOverlap`", async () => {
    const { page, answers, readAgain, sent } = await openRow(() => bad("tech_busy", 409));
    await pressMain(page);
    expect(page.words()).toContain("Carlos has another job now");
    answers.now = () => good({ techNotified: true });

    await page.press("Do it anyway");

    expect(sent().at(-1)).toMatchObject({ body: { techId: CARLOS, allowOverlap: true } });
    expect(readAgain()).toBe(1);
    expect(page.words()).not.toContain("Carlos has another job now");
  });

  it("Given no network, then the dialog stays with the words and can be sent again", async () => {
    const { page, readAgain, sent } = await openRow(() => bad("service_unavailable"));

    await pressMain(page);

    // The answer may be what was lost, so the lists are read again.
    expect(readAgain()).toBe(1);
    expect(page.words()).toContain("No connection. Try again.");
    await pressMain(page);
    expect(sent()).toHaveLength(2);
  });

  it("Given the job moved on or has another tech, then the words say so and only Close is left", async () => {
    const { page, readAgain, sent } = await openRow(() => bad("job_tech_changed", 409));

    await pressMain(page);

    expect(readAgain()).toBe(1);
    expect(page.words()).toContain("This job changed");
    await page.press("Close");
    expect(page.words()).not.toContain("This job changed");
    expect(sent()).toHaveLength(1);
  });
});

// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Background, B673). Which street Today
// has, by what this browser keeps, the device's own clock and the jobs. The rule: @jovi/shared.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mascotsIn, streetIn, stubStreetLayout } from "../../../../test/street-layout.fake";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** A time on the device's own clock. */
const at = (hour: number, minute = 0) => new Date(2026, 11, 22, hour, minute);
const jobsOf = (left: number, closed: number) => ({ toDo: left, closed });
const SOME_LEFT = jobsOf(1, 3);
const ALL_CLOSED = jobsOf(0, 3);

let host: HTMLElement;
let root: Root;

interface Today {
  background?: string;
  look?: string;
  now?: Date;
  jobs?: { toDo: number; closed: number } | null;
  hasMascot?: boolean;
}
/** Today's top in a new page of a browser that keeps this look and background. */
async function open({
  background = "street",
  look = "light",
  now = at(10),
  jobs = SOME_LEFT,
  hasMascot = false,
}: Today) {
  stubStreetLayout();
  localStorage.setItem("jovi.background", background);
  localStorage.setItem("jovi.look", look);
  vi.resetModules();
  const { TodayStreet } = await import("..");
  await act(async () =>
    root.render(
      <TodayStreet now={now} jobs={jobs} hasMascot={hasMascot}>
        <header>
          <h1>Good morning, Dana</h1>
          <p>Tuesday, December 22</p>
          <div>
            <button type="button">New job</button>
          </div>
        </header>
      </TodayStreet>,
    ),
  );
  return [...streetIn(host), ...mascotsIn(host)];
}

beforeEach(() => {
  host = document.createElement("main");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("the street on Today (B673)", () => {
  it.each([
    ["before 17:00 it is morning and he waves", { now: at(16, 59) }, "morning", "wave"],
    ["from 17:00 it is evening and he gives a thumbs up", { now: at(17) }, "evening", "thumbs-up"],
    ["at 23:00 it is still the evening street", { now: at(23) }, "evening", "thumbs-up"],
    [
      "after 17:00 with all jobs done or canceled he sleeps",
      { now: at(18), jobs: ALL_CLOSED },
      "evening",
      "asleep",
    ],
    ["in Dark it is the night street in the morning too", { look: "dark" }, "night", "wave"],
  ])("Given the street, then %s", async (_, today, sky, pose) => {
    const drawn = await open(today);

    expect(drawn).toEqual([`houses-${sky}`, `sky-${sky}`, pose]);
  });

  it.each([
    ["he already shows on Today", { hasMascot: true }],
    ["the jobs are not known yet", { jobs: null }],
  ])("Given %s, then the street has no mascot", async (_, today) => {
    const drawn = await open(today);

    expect(drawn).toEqual(["houses-morning", "sky-morning"]);
  });

  it.each(["clean", "sky", "sand", "sage", "beach"])(
    "Given `%s`, then Today has its header and no picture",
    async (background) => {
      const drawn = await open({ background });

      expect(drawn).toEqual([]);
      expect(host.querySelector("h1")?.textContent).toBe("Good morning, Dana");
    },
  );
});

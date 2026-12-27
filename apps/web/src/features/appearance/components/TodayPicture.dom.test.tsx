// Specs: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Background, B673) and
// 2026-12-26-1800-more-backgrounds (B781). Which picture Today has, by what this browser keeps, the device's own clock and the jobs. The rule: @jovi/shared.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  mascotsIn,
  scenesIn,
  streetIn,
  stubStreetLayout,
  wideScene,
} from "../../../../test/street-layout.fake";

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
  titleEnd?: number;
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
  titleEnd = 300,
}: Today) {
  stubStreetLayout({ titleEnd });
  localStorage.setItem("jovi.background", background);
  localStorage.setItem("jovi.look", look);
  vi.resetModules();
  const { TodayPicture } = await import("..");
  await act(async () =>
    root.render(
      <TodayPicture now={now} jobs={jobs} hasMascot={hasMascot}>
        <header>
          <h1>Good morning, Dana</h1>
          <p>Tuesday, December 22</p>
          <div>
            <button type="button">New job</button>
          </div>
        </header>
      </TodayPicture>,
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

describe("a scene on Today (B781)", () => {
  it.each([
    ["road", []],
    ["workshop", ["lean"]],
    ["town", []],
    ["lights", []],
    ["kites", []],
    ["close", ["peek"]],
  ] as const)(
    "Given %s, then its drawing shows with the closed part of the day, and the mascot only where he belongs",
    async (scene, mascots) => {
      const drawn = await open({ background: scene, look: "dark", jobs: jobsOf(3, 1) });

      expect(scenesIn(host)).toEqual([wideScene(scene, "dark", 0.25, true)]);
      expect(drawn).toEqual(mascots);
    },
  );

  it.each([
    ["he already shows on Today", { hasMascot: true }, 0.75],
    ["the jobs are not known yet", { jobs: null }, 0],
  ])("Given %s, then the workshop hangs his wrench on the wall", async (_, today, share) => {
    const drawn = await open({ background: "workshop", ...today });

    expect(scenesIn(host)).toEqual([wideScene("workshop", "light", share, false)]);
    expect(drawn).toEqual([]);
  });

  it("Given words with no room beside them, then the scene shows under them", async () => {
    const drawn = await open({ background: "close", titleEnd: 900 });

    expect(scenesIn(host)).toHaveLength(1);
    expect(drawn).toEqual(["peek"]);
    expect(host.querySelector(".scene-sky")).not.toBeNull();
  });

  it("Given a screen reader or a mouse, then nothing of the scene is read out or pressed", async () => {
    await open({ background: "workshop" });

    const images = [...host.querySelectorAll("img")];
    expect(images).toHaveLength(2);
    expect(images.map((one) => one.alt)).toEqual(["", ""]);
    expect(images.every((one) => one.closest('[aria-hidden="true"]'))).toBe(true);
  });
});

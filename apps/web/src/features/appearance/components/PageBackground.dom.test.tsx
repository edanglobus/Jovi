// Specs: agent-os/specs/2026-12-28-1000-full-page-backgrounds, and the rules of the day it keeps from
// 2026-12-25-2235-backgrounds-dark-mode (B673) and 2026-12-26-1800-more-backgrounds (B781).
import { drawScene } from "@jovi/shared";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  mascotsIn,
  scenesIn,
  streetIn,
  wideScene,
} from "../../../../test/background-pictures.fake";
import { cssRules, declared } from "../../../../test/css-rules";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** A time on the device's own clock. */
const at = (hour: number, minute = 0) => new Date(2026, 11, 22, hour, minute);
const jobsOf = (toDo: number, closed: number) => ({ toDo, closed });
const SOME_LEFT = jobsOf(1, 3);

let host: HTMLElement;
let root: Root;

interface Page {
  background?: string;
  look?: string;
  now?: Date;
  jobs?: { toDo: number; closed: number } | null;
  hasMascot?: boolean;
  isPhone?: boolean;
}
function Today({ useDay }: { useDay: () => void }) {
  useDay();
  return <h1>Today</h1>;
}

/** Today in a new page of a browser that keeps this look and background. `leave`: another page opens. */
async function open({
  background = "street",
  look = "light",
  now = at(10),
  jobs = SOME_LEFT,
  hasMascot = false,
  isPhone = false,
}: Page) {
  vi.useFakeTimers({ now });
  localStorage.setItem("jovi.background", background);
  localStorage.setItem("jovi.look", look);
  vi.resetModules();
  const { PageBackground, useDayOnPage } = await import("..");
  const show = (page: "today" | "other") =>
    act(async () =>
      root.render(
        <>
          <PageBackground isPhone={isPhone} />
          {page === "today" ? (
            <Today useDay={() => useDayOnPage({ jobs, hasMascot })} />
          ) : (
            <h1>Jobs</h1>
          )}
        </>,
      ),
    );
  await show("today");
  // The drawing loads after the page.
  await act(() => vi.dynamicImportSettled());
  return { leave: () => show("other") };
}
const drawn = () => [...streetIn(host), ...mascotsIn(host)];

beforeEach(() => {
  host = document.createElement("main");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  localStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("the street behind the page", () => {
  it.each([
    ["before 17:00 it is morning and he waves", { now: at(16, 59) }, "morning", "wave"],
    ["from 17:00 it is evening and he gives a thumbs up", { now: at(17) }, "evening", "thumbs-up"],
    ["at 23:00 it is still the evening street", { now: at(23) }, "evening", "thumbs-up"],
    [
      "after 17:00 with all jobs done or canceled he sleeps",
      { now: at(18), jobs: jobsOf(0, 3) },
      "evening",
      "asleep",
    ],
    ["in Dark it is the night street in the morning too", { look: "dark" }, "night", "wave"],
  ])("Given the street, then %s", async (_, today, sky, pose) => {
    await open(today);

    expect(drawn()).toEqual([`houses-${sky}`, pose]);
  });

  it.each([
    ["he already shows on Today", { hasMascot: true }],
    ["the jobs are not known yet", { jobs: null }],
  ])("Given %s, then the street has no mascot", async (_, today) => {
    await open(today);

    expect(drawn()).toEqual(["houses-morning"]);
  });

  it("Given another page opens after Today, then the street stays and he goes", async () => {
    const { leave } = await open({});

    await leave();

    expect(drawn()).toEqual(["houses-morning"]);
  });
});

describe("a scene behind the page", () => {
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
      await open({ background: scene, look: "dark", jobs: jobsOf(3, 1) });

      expect(scenesIn(host)).toEqual([wideScene(scene, "dark", 0.25, true)]);
      expect(drawn()).toEqual(mascots);
    },
  );

  it("Given Today told a day that is three quarters done, when another page opens, then the drawing keeps it, without him", async () => {
    const { leave } = await open({ background: "workshop" });

    await leave();

    expect(scenesIn(host)).toEqual([wideScene("workshop", "light", 0.75, false)]);
    expect(drawn()).toEqual([]);
  });

  it("Given a phone's window, then it is the narrow drawing", async () => {
    await open({ background: "town", isPhone: true });

    const narrow = drawScene({
      scene: "town",
      size: "narrow",
      look: "light",
      share: 0.75,
      hasMascot: true,
    });
    expect(scenesIn(host)).toEqual([narrow]);
  });
});

describe("every background", () => {
  it.each(["sky", "sand", "sage"])(
    "Given `%s`, then its color runs over the page with no drawing",
    async (background) => {
      await open({ background });

      expect(host.querySelector(".page-background")).not.toBeNull();
      expect(host.querySelectorAll("img")).toHaveLength(0);
    },
  );

  it.each(["clean", "beach"])("Given `%s`, then nothing is behind the page", async (background) => {
    await open({ background });

    expect(host.innerHTML).toBe("<h1>Today</h1>");
  });

  it("Given a screen reader or a mouse, then nothing of it is read out or pressed", async () => {
    await open({ background: "workshop" });

    const box = host.querySelector(".page-background");
    const images = [...host.querySelectorAll("img")];
    expect(box?.getAttribute("aria-hidden")).toBe("true");
    expect(box?.textContent).toBe("");
    expect(images.map((one) => one.alt)).toEqual(["", ""]);
    expect(images.every((one) => box?.contains(one))).toBe(true);
  });

  it("Given a long page, then it takes no room and stays in the window while the page moves", async () => {
    await open({ background: "town" });

    const rules = cssRules(`${import.meta.dirname}/../page-background.css`);
    const box = host.querySelector(".page-background") as HTMLElement;
    expect(declared(rules, box, "position")).toEqual(["absolute"]);
    expect(declared(rules, box, "pointer-events")).toEqual(["none"]);
    expect(declared(rules, box.firstElementChild as HTMLElement, "position")).toEqual(["sticky"]);
  });
});

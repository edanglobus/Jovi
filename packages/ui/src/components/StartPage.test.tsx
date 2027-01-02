// @vitest-environment happy-dom
// B1051, spec 2027-01-02-0900-opening-the-app.
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount, readAloud } from "../../testing/phone";

// In a test react-native-web ends every movement at once; here the steps count.
vi.hoisted(() => {
  vi.stubEnv("NODE_ENV", "development");
});
vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

const page = { name: "Servlex", line: "Your day, sorted" };

/** As the app starts: nothing was drawn yet, and the phone is asked about motion. */
async function start(isStill: boolean) {
  vi.resetModules();
  const { AccessibilityInfo } = await import("react-native");
  vi.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(isStill);
  const { StartPage } = await import("./StartPage");
  const view = mount(<StartPage {...page} />);
  const wait = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms));
  await wait(0);
  return { view, wait, StartPage };
}

/** How many pieces of the line are white, and whether the words show. */
function drawn(host: HTMLElement) {
  const seen = (node: Element | null | undefined) =>
    Number(node?.parentElement?.style.opacity) >= 1;
  const pieces = [...host.querySelectorAll("svg")].filter((svg) =>
    svg.querySelector("[stroke-dasharray]"),
  );
  const words = [...host.querySelectorAll('[dir="auto"]')].find(
    (one) => one.textContent === page.line,
  );
  return { pieces: pieces.filter(seen).length, words: seen(words) };
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "Date", "requestAnimationFrame", "cancelAnimationFrame"],
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("@jovi/ui StartPage", () => {
  it("Given the app opens, then the line draws itself to its end, and only then the words show", async () => {
    const { view, wait } = await start(false);
    const first = drawn(view.host);
    await wait(350);
    const half = drawn(view.host);
    await wait(700);

    expect(first).toEqual({ pieces: 0, words: false });
    expect(half.pieces).toBeGreaterThan(3);
    expect(half.pieces).toBeLessThan(17);
    expect(half.words).toBe(false);
    expect(drawn(view.host)).toEqual({ pieces: 20, words: true });
    view.done();
  });

  it("Given the page is made again while the app opens, then the line goes on where it was", async () => {
    const { view, wait, StartPage } = await start(false);
    await wait(350);
    const before = drawn(view.host).pieces;
    view.done();

    const again = mount(<StartPage {...page} />);

    expect(before).toBeGreaterThan(3);
    expect(drawn(again.host).pieces).toBeGreaterThanOrEqual(before);
    again.done();
  });

  it("Given motion is turned off on the phone, then the whole logo is there at once", async () => {
    const { view, StartPage } = await start(true);
    const first = drawn(view.host);
    view.done();
    const again = mount(<StartPage {...page} />);

    expect(first).toEqual({ pieces: 20, words: true });
    expect(drawn(again.host)).toEqual(first);
    again.done();
  });

  it("Given a screen reader, then it hears the name and the line, and nothing once the day is there", async () => {
    const { view, StartPage } = await start(true);
    const heard = readAloud(view.host);
    view.show(<StartPage {...page} isLeaving />);

    expect(heard).toBe("Servlex Your day, sorted");
    expect(readAloud(view.host)).toBe("");
    expect(view.host.innerHTML).toMatch(/pointer-?events/i);
    view.done();
  });
});

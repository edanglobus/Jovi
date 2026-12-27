// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Background, B673). The street behind the
// top of Today. Sizes come from test/street-layout.fake.ts; the real page is in the browser check.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cssRules, declared } from "../../../test/css-rules";
import {
  mascotsIn,
  type Sizes,
  streetIn,
  stubStreetLayout,
} from "../../../test/street-layout.fake";
import { MascotStreet } from ".";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const folder = import.meta.dirname;
const rules = readdirSync(folder)
  .filter((file) => file.endsWith(".css"))
  .flatMap((file) => cssRules(join(folder, file)));

let host: HTMLElement;
let root: Root;

const Header = () => (
  <header>
    <div>
      <h1>Good morning, Dana</h1>
      <p>Tuesday, December 22</p>
    </div>
    <div>
      <button type="button">New job</button>
    </div>
  </header>
);

const draw = (page: ReactNode) => act(async () => root.render(page));
async function open(sizes: Partial<Sizes> = {}) {
  const layout = stubStreetLayout(sizes);
  await draw(
    <MascotStreet sky="morning" pose="wave">
      <Header />
    </MascotStreet>,
  );
  return { change: (next: Partial<Sizes>) => act(async () => layout.change(next)) };
}

const header = () => host.querySelector("header") as HTMLElement;
/** From this element up to `<main>`, without it. */
function upFrom(one: Element | null): HTMLElement[] {
  return one && one !== host ? [one as HTMLElement, ...upFrom(one.parentElement)] : [];
}
/** The picture's outer box: all of the street and nothing of the header. */
function picture(): HTMLElement {
  const first = [...host.querySelectorAll("*")].find(
    (one) => !one.contains(header()) && !header().contains(one) && streetIn(one).length > 0,
  );
  if (!first) throw new Error("no picture of the street");
  return first as HTMLElement;
}
const styleOf = (one: HTMLElement, name: string) => [
  ...declared(rules, one, name),
  ...(one.style.getPropertyValue(name) ? [one.style.getPropertyValue(name)] : []),
];
const drawn = () => [...streetIn(host), ...mascotsIn(host)];
/** What the picture adds between the header and the first card. */
const spaceUnder = () => Number.parseFloat(header().parentElement?.style.paddingBlockEnd || "0");
const ALL = ["houses-morning", "sky-morning", "wave"];

beforeEach(() => {
  host = document.createElement("main");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("MascotStreet (B673)", () => {
  it.each(["morning", "evening", "night"] as const)(
    "Given the %s sky and a pose, then that sky, its houses and that one mascot show, and no other picture",
    async (sky) => {
      stubStreetLayout();

      await draw(
        <MascotStreet sky={sky} pose="thumbs-up">
          <Header />
        </MascotStreet>,
      );

      expect(drawn()).toEqual([`houses-${sky}`, `sky-${sky}`, "thumbs-up"]);
    },
  );

  it("Given no pose, then the sky and houses show with no mascot", async () => {
    stubStreetLayout();

    await draw(
      <MascotStreet sky="evening" pose={null}>
        <Header />
      </MascotStreet>,
    );

    expect(drawn()).toEqual(["houses-evening", "sky-evening"]);
  });

  it("Given the street, then the picture is out of the flow and the header is the same as on Clean, so the first card starts at the same place", async () => {
    stubStreetLayout();
    await draw(<Header />);
    const onClean = header().outerHTML;

    await open();

    const takesRoom = ["margin", "padding", "height", "block-size", "min-height", "gap"];
    const around = upFrom(header().parentElement);
    expect(styleOf(picture(), "position")).toEqual(["absolute"]);
    expect(header().outerHTML).toBe(onClean);
    expect(around.flatMap((one) => takesRoom.flatMap((name) => styleOf(one, name)))).toEqual([]);
  });

  it("Given a screen reader or a mouse, then nothing of the picture is read out or pressed", async () => {
    await open();

    const images = [...picture().querySelectorAll("img")];
    expect(picture().closest('[aria-hidden="true"]')).not.toBeNull();
    expect(images.map((one) => one.getAttribute("alt"))).toEqual(images.map(() => ""));
    expect(picture().textContent).toBe("");
    expect(picture().querySelectorAll("title, a, button, [tabindex]")).toHaveLength(0);
    expect(upFrom(picture()).flatMap((one) => styleOf(one, "pointer-events"))).toContain("none");
  });

  it("Given a long line under a short title, then the houses start 24 px after the line's own words, not after its box", async () => {
    await open({ titleEnd: 300, lineEnd: 500 });

    expect(drawn()).toEqual(ALL);
    expect(picture().outerHTML).toMatch(/\b524px/);
  });

  it("Given words that grow into his place and shrink again, then he goes under them at once and comes back", async () => {
    const { change } = await open();
    const before = drawn();

    await change({ titleEnd: 900 });
    const large = spaceUnder();
    await change({ titleEnd: 300 });

    expect(before).toEqual(ALL);
    expect(large).toBeGreaterThan(0);
    expect(spaceUnder()).toBe(0);
    expect(drawn()).toEqual(ALL);
  });

  it("Given New job stands in his place, or a phone's screen, then the street shows whole under the words and the first card moves down for it", async () => {
    const { change } = await open({ page: 800, titleEnd: 300, buttonsStart: 610 });
    const onNewJob = [drawn(), spaceUnder()];

    await change({ page: 390, titleEnd: 200, buttonsStart: 380 });

    // 134 px of street and 8 px of air.
    expect(onNewJob).toEqual([ALL, 142]);
    expect([drawn(), spaceUnder()]).toEqual([ALL, 142]);
  });
});

// @vitest-environment happy-dom
// B540, spec 2026-12-23-1555-bax-character. The gap itself is seen in the story's screenshot.
import { describe, expect, it, vi } from "vitest";
import { mount, readAloud } from "../../testing/phone";
import { Badge, PeekOver } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

describe("@jovi/ui PeekOver", () => {
  it("Given a card, then only the card is read aloud, and no press lands on the picture", () => {
    const view = mount(
      <PeekOver source={{ uri: "data:," }} size={280} top={0.2} edge={0.5}>
        <Badge>Get started</Badge>
      </PeekOver>,
    );

    expect(readAloud(view.host)).toBe("Get started");
    expect(view.host.innerHTML).toMatch(/pointer-events|r-pointerEvents/);
    view.done();
  });

  // Spec 2026-12-25-2050-iphone-screens: a phone gives a picture its file's own height, a browser does not.
  it("Given `PeekOver`, then the picture's width and height both come from its box", () => {
    const view = mount(
      <PeekOver source={{ uri: "data:,peek" }} size={280} top={0.2} edge={0.5}>
        <Badge>Get started</Badge>
      </PeekOver>,
    );
    const picture = view.host.querySelector("img")?.parentElement as HTMLElement;

    expect(picture.style.width || getComputedStyle(picture).width).toBe("100%");
    expect(picture.style.height || getComputedStyle(picture).height).toBe("100%");
    view.done();
  });
});

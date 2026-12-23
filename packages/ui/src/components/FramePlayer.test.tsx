// @vitest-environment happy-dom
// B543, spec 2026-12-23-1555-bax-character.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "../../testing/phone";
import { FramePlayer } from "../index";

const motion = vi.hoisted(() => ({ reduced: false }));

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("../motion/reduced-motion", () => ({
  isMotionReduced: () => motion.reduced,
  watchReducedMotion: () => undefined,
}));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

const player = (
  <FramePlayer
    still={{ uri: "data:still" }}
    sheet={{ uri: "data:sheet" }}
    columns={3}
    rows={1}
    order={[0, 1, 2]}
    framesPerSecond={16}
    size={90}
  />
);

describe("@jovi/ui FramePlayer", () => {
  beforeEach(() => {
    motion.reduced = false;
  });

  it("Given frames, then only they show, silent", () => {
    const view = mount(player);

    expect(view.host.innerHTML).not.toContain("data:still");
    expect(view.host.innerHTML).toContain("data:sheet");
    expect(view.host.querySelector("[aria-hidden]")).not.toBeNull();
    view.done();
  });

  it("Given reduced motion, then only the still picture shows and the frames are never loaded", () => {
    motion.reduced = true;
    const view = mount(player);

    expect(view.host.innerHTML).toContain("data:still");
    expect(view.host.innerHTML).not.toContain("data:sheet");
    view.done();
  });
});

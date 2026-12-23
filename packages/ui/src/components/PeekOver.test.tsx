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
});

// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-22-2011-phone-primitives. Looks and sizes: visual/phone-primitives.spec.ts.
import { describe, expect, it, vi } from "vitest";
import { mount, readAloud } from "../../testing/phone";
import { Badge } from "../index";

vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);
vi.mock("../haptic", () => ({ haptic: vi.fn() }));

// Text comes from a value, as with `t()`: lint refuses raw text outside a <Text>.
const DONE = "Done";
const ON_THE_WAY = "On the way";

describe("@jovi/ui Badge", () => {
  it("Given each Badge tone, then the dot is hidden from screen readers", () => {
    for (const tone of ["success", "warning", "error", "info", "neutral"] as const) {
      const view = mount(<Badge tone={tone}>{DONE}</Badge>);

      const hidden = view.host.querySelectorAll('[aria-hidden="true"]');

      expect(hidden, tone).toHaveLength(1);
      expect(readAloud(view.host), tone).toBe("Done");
      view.done();
    }
  });

  // Spec: agent-os/specs/2026-12-23-1331-one-status-word (B481).
  it("Given a hollow Badge, when it shows on phone, then its dot is a ring in the tone's color", () => {
    const view = mount(
      <Badge tone="info" hollow>
        {ON_THE_WAY}
      </Badge>,
    );

    const dot = view.host.querySelector<HTMLElement>('[aria-hidden="true"]')?.dataset.class;

    expect(dot).toMatch(/\bborder-status-info\b/);
    expect(dot).toContain("rounded-full");
    expect(dot).not.toContain("bg-status-");
    expect(readAloud(view.host)).toBe("On the way");
    view.done();
  });
});

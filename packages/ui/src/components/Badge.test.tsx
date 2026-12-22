// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-22-2011-phone-primitives. Looks and sizes: visual/phone-primitives.spec.ts.
import { describe, expect, it, vi } from "vitest";
import { mount, readAloud } from "../../testing/phone";
import { Badge } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));

// Text comes from a value, as with `t()`: lint refuses raw text outside a <Text>.
const DONE = "Done";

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
});

// @vitest-environment happy-dom
// B353, spec 2026-12-22-0900-ux-review.
import { describe, expect, it, vi } from "vitest";
import { mount } from "../../testing/phone";
import { CountRow } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

describe("@jovi/ui CountRow", () => {
  it.each([
    { disabled: false, calls: 1 },
    { disabled: true, calls: 0 },
  ])(
    "Given disabled is $disabled, then a press on less, more or Remove does $calls thing",
    (row) => {
      const press = { less: vi.fn(), more: vi.fn(), remove: vi.fn() };
      const view = mount(
        <CountRow
          title="Key blank"
          line="$4.00 each"
          count={2}
          disabled={row.disabled}
          onLess={press.less}
          onMore={press.more}
          onRemove={press.remove}
          words={{
            remove: "Remove",
            less: "One less",
            more: "One more",
            removeNamed: "Remove key",
          }}
        />,
      );
      for (const name of ["One less", "One more", "Remove key"]) {
        view.host.querySelector<HTMLElement>(`[aria-label="${name}"]`)?.click();
      }

      for (const done of Object.values(press)) expect(done).toHaveBeenCalledTimes(row.calls);
      view.done();
    },
  );
});

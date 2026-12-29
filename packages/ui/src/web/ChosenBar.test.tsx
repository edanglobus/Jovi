// @vitest-environment happy-dom
// B927, spec 2026-12-28-1400-servlex-look: the bar of the chosen lines.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { ChosenBar, JobListLine } from "./index";

function mount(node: React.ReactNode) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(node));
  return {
    host,
    done: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}

it("Given chosen lines, then the bar says how many and each action does its own", () => {
  const onCancel = vi.fn();
  const onClear = vi.fn();
  const view = mount(
    <ChosenBar
      label="Chosen jobs"
      count="3 chosen"
      actions={[
        { label: "Give to", items: [{ label: "Mike" }] },
        { label: "Cancel jobs", onPress: onCancel },
      ]}
      clear={{ label: "Clear", onPress: onClear }}
    />,
  );
  const [give, cancel, clear] = [...view.host.querySelectorAll("button")];

  expect(view.host.querySelector("section")?.getAttribute("aria-label")).toBe("Chosen jobs");
  expect(view.host.querySelector("p")?.textContent).toBe("3 chosen");
  expect(give?.getAttribute("aria-haspopup")).toBe("menu");
  act(() => cancel?.click());
  act(() => clear?.click());
  expect(onCancel).toHaveBeenCalledTimes(1);
  expect(onClear).toHaveBeenCalledTimes(1);
  view.done();
});

it("Given a line with a box, when the box is pressed, then the line is chosen and does not open", () => {
  const onOpen = vi.fn();
  const onChange = vi.fn();
  const view = mount(
    <JobListLine
      time="2:15 PM"
      title="Nina Patel"
      step="Needs a tech"
      box={{ label: "Choose Nina Patel", isOn: false, onChange }}
      onOpen={onOpen}
    />,
  );
  act(() => view.host.querySelector<HTMLElement>('[role="checkbox"]')?.click());

  expect(onChange).toHaveBeenCalledWith(true);
  expect(onOpen).not.toHaveBeenCalled();
  view.done();
});

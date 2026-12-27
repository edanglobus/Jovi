// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-27-1930-calendar-and-jobs (E2, E4): the web's line of hours per tech.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TechBoard, type TechBoardLine } from "./index";

const line = (id: number, parts: Partial<TechBoardLine> = {}): TechBoardLine => ({
  techId: `tech-${id}`,
  name: `Tech ${id}`,
  isPicked: false,
  isOff: false,
  bars: [],
  label: `Tech ${id}, no jobs`,
  ...parts,
});

let close: () => void = () => undefined;
afterEach(() => close());

function mount(lines: TechBoardLine[]) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const onPick = vi.fn();
  const words = { everyone: "Everyone", off: "Off", all: "All 8 techs", fewer: "Fewer" };
  act(() =>
    root.render(<TechBoard label="Techs" hours={[]} now={null} {...{ lines, words, onPick }} />),
  );
  close = () => {
    act(() => root.unmount());
    host.remove();
  };
  const buttons = () => [...host.querySelectorAll("button")];
  return {
    onPick,
    techs: () => buttons().flatMap((one) => one.getAttribute("aria-label")?.split(",")[0] ?? []),
    press: (name: string) =>
      act(() =>
        buttons()
          .find((one) => one.textContent === name)
          ?.click(),
      ),
  };
}

describe("@jovi/ui/web TechBoard", () => {
  it("Given eight techs, then five show and the rest wait for a press; the picked one always shows", () => {
    const board = mount([1, 2, 3, 4, 5, 6, 7, 8].map((id) => line(id, { isPicked: id === 8 })));
    const first = board.techs();
    board.press("All 8 techs");
    const all = board.techs();
    board.press("Fewer");

    expect(first).toEqual(["Tech 1", "Tech 2", "Tech 3", "Tech 4", "Tech 5", "Tech 8"]);
    expect(all).toHaveLength(8);
    expect(board.techs()).toHaveLength(6);
  });

  it("Given a tech, when pressed, then they are picked; pressed again, or Everyone, then nobody is", () => {
    const board = mount([line(1), line(2, { isPicked: true })]);

    for (const name of ["Tech 1", "Tech 2", "Everyone"]) board.press(name);

    expect(board.onPick.mock.calls).toEqual([["tech-1"], [null], [null]]);
  });
});

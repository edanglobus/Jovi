// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-22-2308-help-screens (B328). The phone row and the web row.
import { describe, expect, it, vi } from "vitest";
import { mount, press, readAloud } from "../../testing/phone";
import * as phone from "../index";
import * as web from "../web";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));

const QUESTION = "How is the money split worked out?";
const ANSWER = "Parts are paid back first.";

type Row = (props: { question: string; answer: string }) => React.ReactElement;

describe.each([
  ["@jovi/ui", phone],
  ["@jovi/ui/web", web],
])("%s DisclosureRow", (_, door) => {
  it("Given a closed question, when it is pressed, then its answer shows under it and it reads as expanded; pressed again, it closes", () => {
    const DisclosureRow = (door as unknown as { DisclosureRow: Row }).DisclosureRow;
    const view = mount(<DisclosureRow question={QUESTION} answer={ANSWER} />);
    const button = () => view.host.querySelector<HTMLElement>("[aria-expanded]") as HTMLElement;
    // Shown means a screen reader would reach it: not hidden.
    const isShown = () =>
      readAloud(view.host).includes(ANSWER) && !view.host.querySelector("[hidden]");
    const state = () => [button().getAttribute("aria-expanded"), isShown()];
    const closed = state();

    press(button());
    const open = state();
    const text = view.host.textContent ?? "";
    press(button());

    expect(closed).toEqual(["false", false]);
    expect(open).toEqual(["true", true]);
    expect(text.indexOf(ANSWER)).toBeGreaterThan(text.indexOf(QUESTION));
    expect(state()).toEqual(["false", false]);
    view.done();
  });
});

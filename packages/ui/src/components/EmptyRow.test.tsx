// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-23-2100-empty-states (B561): the first row and outline rows.
import { describe, expect, it, vi } from "vitest";
import { mount, readAloud } from "../../testing/phone";
import { Badge, Button, EmptyRow, OutlineRows } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

describe("@jovi/ui EmptyRow", () => {
  it("Given words and a button, then all are read and the icon is silent", () => {
    const view = mount(
      <EmptyRow title="Your first job goes here" body="Add it when a customer calls.">
        <Button>New job</Button>
      </EmptyRow>,
    );

    const read = readAloud(view.host);
    expect(read).toContain("Your first job goes here");
    expect(read).toContain("Add it when a customer calls.");
    expect(read).toContain("New job");
    expect(view.host.querySelector("svg")?.closest('[aria-hidden="true"]')).not.toBeNull();
    view.done();
  });
});

describe("@jovi/ui OutlineRows", () => {
  it("Given rows, then a screen reader hears nothing of them", () => {
    const view = mount(<OutlineRows rows={3} />);

    expect(readAloud(view.host).trim()).toBe("");
    expect(view.host.querySelector('[aria-hidden="true"]')?.children).toHaveLength(3);
    view.done();
  });

  it("Given a picture with words, then the picture is silent and the words are a heading", () => {
    const view = mount(<OutlineRows picture={<Badge>Picture</Badge>} words="Quiet. Too quiet." />);

    expect(readAloud(view.host)).not.toContain("Picture");
    expect(view.host.querySelector("h1,h2,[role=heading]")?.textContent).toBe("Quiet. Too quiet.");
    view.done();
  });
});

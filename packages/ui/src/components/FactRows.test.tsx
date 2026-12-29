// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B902), "The job page": its facts and its history.
import { describe, expect, it, vi } from "vitest";
import { mount } from "../../testing/phone";
import { FactRows, HistoryLine } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));

describe("@jovi/ui FactRows", () => {
  it("Given a row with a blue word, then the word is a button that says what it changes", () => {
    const onPress = vi.fn();
    const action = { label: "Change", spoken: "Change the tech", onPress };
    const view = mount(
      <FactRows
        rows={[
          { key: "job", label: "Job", value: "Rekey #5101" },
          { key: "tech", label: "Tech", value: "Dana Fox", action },
        ]}
      />,
    );
    const button = view.host.querySelector<HTMLElement>('[role="button"], button');
    button?.click();

    expect(view.host.textContent).toBe("JobRekey #5101TechDana FoxChange");
    expect(button?.getAttribute("aria-label")).toBe("Change the tech");
    expect(onPress).toHaveBeenCalledTimes(1);
    view.done();
  });

  it("Given a row to copy, then the whole row is one button, and says Copied once it did", () => {
    const onPress = vi.fn();
    const row = (done: string | null) => (
      <FactRows
        rows={[
          {
            key: "phone",
            label: "Phone",
            value: "512-555-0117",
            copy: { spoken: "Copy the phone number", done, onPress },
          },
        ]}
      />
    );
    const view = mount(row(null));
    const button = () => view.host.querySelector<HTMLElement>('[role="button"], button');
    button()?.click();

    expect(button()?.getAttribute("aria-label")).toBe("Copy the phone number, 512-555-0117");
    expect(onPress).toHaveBeenCalledTimes(1);
    view.show(row("Copied"));
    expect(view.host.textContent).toBe("Copied512-555-0117");
    expect(button()?.getAttribute("aria-label")).toBe("Copied, 512-555-0117");
    view.done();
  });

  it("Given no rows or no events, then there is no empty card", () => {
    const view = mount(<FactRows rows={[]} />);
    expect(view.host.textContent).toBe("");
    expect(view.host.querySelector(".bg-bg-card")).toBeNull();
    view.show(<HistoryLine events={[]} />);
    expect(view.host.querySelector(".bg-bg-card")).toBeNull();
    view.done();
  });
});

describe("@jovi/ui HistoryLine", () => {
  it("Given what happened, then each has its time, in the order given", () => {
    const view = mount(
      <HistoryLine
        events={[
          { key: "2", title: "Dana arrived", time: "1:04 PM", color: "arrived" },
          { key: "1", title: "Sam added the job", time: "8:02 AM", color: "needsTech" },
        ]}
      />,
    );
    expect(view.host.textContent).toBe("Dana arrived1:04 PMSam added the job8:02 AM");
    view.done();
  });
});

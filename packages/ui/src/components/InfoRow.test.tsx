// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-23-1645-phone-tech-job-page (B378), "Components".
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { mount, readAloud } from "../../testing/phone";
import { GroupCard, InfoRow } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
// The web drops `accessible`, which is what makes a phone read a row as one: keep it to see it.
vi.mock("react-native", async (load) => {
  const real = await load<{ View: React.ElementType }>();
  return {
    ...real,
    View: ({ accessible, ...props }: { accessible?: boolean }) =>
      createElement(real.View, { ...props, dataSet: { together: accessible } }),
  };
});

describe("@jovi/ui InfoRow", () => {
  it("Given `InfoRow`, then its label and value are read together and it is no button", () => {
    const view = mount(
      <GroupCard title="Know before you go">
        <InfoRow icon="message" label="Note from the office" value="Dog in the yard" />
      </GroupCard>,
    );

    const together = [...view.host.querySelectorAll('[data-together="true"]')];

    expect(together).toHaveLength(1);
    expect(readAloud(together[0] as HTMLElement)).toMatch(
      /^Note from the office,? Dog in the yard$/,
    );
    expect(view.all("button")).toEqual([]);
    view.done();
  });

  // Spec: agent-os/specs/2026-12-26-1930-job-page-actions (B772)
  it("Given `copy`, then the whole row is one button that says what it copies, and Copied once it did", () => {
    const onPress = vi.fn();
    const row = (done: string | null) =>
      mount(
        <InfoRow
          icon="phone"
          label="Phone"
          value="512-201-4410"
          copy={{ spoken: "Copy the phone number", onPress, done }}
        />,
      );
    const view = row(null);
    const button = view.host.querySelector<HTMLElement>('[role="button"], button');

    button?.click();

    expect(button?.getAttribute("aria-label")).toBe("Copy the phone number, 512-201-4410");
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(view.host.textContent).not.toContain("Copied");
    view.done();
    const copied = row("Copied");
    expect(copied.host.textContent).toContain("Copied");
    copied.done();
  });
});

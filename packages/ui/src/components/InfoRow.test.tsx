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
});

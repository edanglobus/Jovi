// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-23-1645-phone-tech-job-page (B378), "Components". Scrolling: visual/phone-detail.spec.ts.
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { mount, press } from "../../testing/phone";
import { Badge, DetailPage } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) => {
  const real = await load<{ ScrollView: React.ElementType }>();
  return {
    ...real,
    ScrollView: (props: object) => {
      scrolls.props = { ...props };
      return createElement(real.ScrollView, { ...props, testID: "scroll" });
    },
  };
});

const scrolls = vi.hoisted(() => ({ props: {} as Record<string, unknown> }));
const CONTENT = "Content";
const FOOTER = "Footer";
const insets = { top: 59, bottom: 34 };

describe("@jovi/ui DetailPage", () => {
  it("Given `DetailPage` with a footer, then the footer stays in place while the content scrolls; without one, no bar shows", () => {
    const parts = { title: "#1042", onBack: vi.fn(), backLabel: "Back", insets };
    const view = mount(
      <DetailPage {...parts} footer={<Badge>{FOOTER}</Badge>}>
        <Badge>{CONTENT}</Badge>
      </DetailPage>,
    );
    const scroll = () => view.host.querySelector('[data-testid="scroll"]');
    const page = () => view.host.firstElementChild;
    const withFooter = page()?.childElementCount ?? 0;

    expect(scroll()?.textContent).toContain(CONTENT);
    expect(scroll()?.textContent).not.toContain(FOOTER);
    expect(view.host.textContent).toContain(FOOTER);

    view.show(
      <DetailPage {...parts}>
        <Badge>{CONTENT}</Badge>
      </DetailPage>,
    );

    expect(page()?.childElementCount).toBe(withFooter - 1);
    view.done();
  });

  // Spec: agent-os/specs/2026-12-24-0643-phone-estimates (B485)
  it("Given `DetailPage` with fields, then a field stays over the keyboard and a button works at the first press while typing", () => {
    const view = mount(
      <DetailPage title="Estimate" onBack={vi.fn()} backLabel="Back" insets={insets}>
        <Badge>{CONTENT}</Badge>
      </DetailPage>,
    );

    expect(scrolls.props).toMatchObject({
      automaticallyAdjustKeyboardInsets: true,
      keyboardShouldPersistTaps: "handled",
    });
    view.done();
  });

  it("Given `DetailPage`, then its title is the one heading and Back is a named button", () => {
    const onBack = vi.fn();
    const view = mount(
      <DetailPage title="#1042" onBack={onBack} backLabel="Back" insets={insets}>
        <Badge>{CONTENT}</Badge>
      </DetailPage>,
    );

    press(view.one("button"));

    expect(view.host.querySelector('h1, h2, [role="heading"]')?.textContent).toBe("#1042");
    expect(view.one("button").getAttribute("aria-label") ?? view.one("button").textContent).toBe(
      "Back",
    );
    expect(onBack).toHaveBeenCalledTimes(1);
    view.done();
  });
});

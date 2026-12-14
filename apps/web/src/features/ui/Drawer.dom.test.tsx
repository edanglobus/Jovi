// Spec: agent-os/specs/2026-12-14-2320-web-dom-tests (Drawer focus, B99 gap).
import { act, type ReactNode, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Drawer } from "./Drawer";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function Screen({ footer }: { footer?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" id="opener" onClick={() => setOpen(true)}>
        Open
      </button>
      <Drawer open={open} title="Details" onClose={() => setOpen(false)} footer={footer}>
        <p>Body</p>
      </Drawer>
    </>
  );
}

function render(footer?: ReactNode) {
  act(() => root.render(<Screen footer={footer} />));
  const opener = host.querySelector<HTMLButtonElement>("#opener") as HTMLButtonElement;
  act(() => {
    opener.focus();
  });
  return opener;
}

function openFrom(opener: HTMLButtonElement) {
  act(() => opener.click());
}

function key(target: Element, init: KeyboardEventInit) {
  act(() => {
    target.dispatchEvent(
      new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }),
    );
  });
}

describe("Drawer focus", () => {
  it("Given a focused button that opens a Drawer, when the Drawer opens, then focus is on the drawer panel", () => {
    const opener = render();

    openFrom(opener);

    const panel = document.querySelector('[role="dialog"]');
    expect(panel).not.toBeNull();
    expect(document.activeElement).toBe(panel);
  });

  it("Given an open Drawer opened from a button, when it closes, then focus is back on that button", () => {
    const opener = render();
    openFrom(opener);

    const close = document.querySelector<HTMLButtonElement>("button[aria-label]");
    act(() => close?.click());

    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("Given an open Drawer, when Escape is pressed and the parent closes it through onClose, then focus is back on the opener", () => {
    const opener = render();
    openFrom(opener);

    key(document.querySelector('[role="dialog"]') as Element, { key: "Escape" });

    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("Given an open Drawer with a footer button, when Tab is pressed on that last control, then focus wraps to the close button, and Shift+Tab there wraps back to the footer button", () => {
    const opener = render(
      <button type="button" id="footer-action">
        Save
      </button>,
    );
    openFrom(opener);
    const close = document.querySelector<HTMLButtonElement>("button[aria-label]") as HTMLElement;
    const footerButton = document.querySelector<HTMLElement>("#footer-action") as HTMLElement;
    act(() => footerButton.focus());

    key(footerButton, { key: "Tab" });
    expect(document.activeElement).toBe(close);

    key(close, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(footerButton);
  });
});
